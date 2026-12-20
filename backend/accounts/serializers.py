from datetime import timedelta
from decimal import Decimal

from dateutil.relativedelta import relativedelta
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.db.models import Avg, Count
from django.utils import timezone
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers

from .models import (
    Announcement,
    Attendance,
    BadgeDefinition,
    ChallengeParticipant,
    CoachAdjustment,
    CoachMessage,
    DietMeal,
    DietPlan,
    DietTemplate,
    Exercise,
    Expense,
    FoodItem,
    GymChallenge,
    GymSession,
    MealLog,
    Member,
    MemberBadge,
    MemberGoal,
    MembershipEnrollment,
    MembershipPlan,
    Notification,
    Payment,
    ProgressLog,
    ProgressPhoto,
    SessionBooking,
    Trainer,
    TrainerReview,
    User,
    WeeklyCoachSummary,
    WorkoutLog,
    WorkoutPlan,
    WorkoutTemplate,
)
from .services.membership import get_active_enrollment, sync_expired_enrollments


def record_progress_snapshot(member, recorded_by=None, notes="Profile measurement update"):
    """Record a body-metric snapshot whenever a member has weight populated."""
    if member.weight is None:
        return None
    today = timezone.localdate()
    latest = member.progress_logs.order_by("-recorded_at", "-id").first()
    if (
        latest
        and latest.recorded_at == today
        and latest.weight == member.weight
        and latest.height == member.height
    ):
        return latest
    return ProgressLog.objects.create(
        member=member,
        recorded_at=today,
        weight=member.weight,
        height=member.height,
        notes=notes,
        recorded_by=recorded_by,
    )


class RegisterSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["username", "email", "password"]
        extra_kwargs = {
            "password": {"write_only": True, "min_length": 6},
        }

    def validate(self, attrs):
        requested_role = (self.initial_data.get("role") or "").strip().lower()
        if requested_role and requested_role != "member":
            raise serializers.ValidationError(
                {"role": "Public registration only creates member accounts."}
            )
        return attrs

    def validate_password(self, value):
        validate_password(value)
        return value

    @transaction.atomic
    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
            role="member",
        )
        Member.objects.get_or_create(user=user)
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        user = authenticate(
            username=data["username"],
            password=data["password"],
        )
        if not user:
            raise serializers.ValidationError("Invalid username or password")
        if not user.is_active:
            raise serializers.ValidationError("This account is inactive.")

        data["user"] = user
        return data


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        validate_password(value, user=self.context["request"].user)
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True)
    username = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        email = (attrs.get("email") or "").strip()
        username = (attrs.get("username") or "").strip()
        if not email and not username:
            raise serializers.ValidationError("Provide an email or username.")
        return attrs


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        try:
            uid = force_str(urlsafe_base64_decode(attrs["uid"]))
            user = User.objects.get(pk=uid, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            raise serializers.ValidationError({"uid": "Invalid reset link."})

        if not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError({"token": "Invalid or expired reset token."})

        validate_password(attrs["new_password"], user=user)
        attrs["user"] = user
        return attrs


class MemberSerializer(serializers.ModelSerializer):
    username = serializers.CharField(write_only=True, required=False)
    email = serializers.EmailField(write_only=True, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, min_length=6)
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False)
    assigned_trainer_name = serializers.CharField(
        source="assigned_trainer.user.username",
        read_only=True,
    )
    qr_payload = serializers.SerializerMethodField()

    class Meta:
        model = Member
        fields = [
            "id",
            "user",
            "username",
            "email",
            "password",
            "phone",
            "age",
            "date_of_birth",
            "gender",
            "height",
            "weight",
            "address",
            "goal",
            "activity_level",
            "fitness_level",
            "diet_preference",
            "dietary_restrictions",
            "injuries",
            "medical_conditions",
            "medications",
            "health_screening_updated_at",
            "assigned_trainer",
            "assigned_trainer_name",
            "qr_token",
            "qr_payload",
            "is_active",
            "join_date",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "qr_token",
            "qr_payload",
            "is_active",
            "health_screening_updated_at",
            "join_date",
            "created_at",
            "updated_at",
        ]

    def get_qr_payload(self, instance):
        return f"FITSPHERE-MEMBER:{instance.qr_token}"

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["username"] = instance.user.username
        data["email"] = instance.user.email
        return data

    def validate(self, attrs):
        if self.instance is None and "user" not in attrs:
            username = (attrs.get("username") or "").strip()
            password = attrs.get("password") or ""
            if not username:
                raise serializers.ValidationError(
                    {"username": "Username is required when creating a new member."}
                )
            if not password:
                raise serializers.ValidationError(
                    {"password": "Password is required when creating a new member."}
                )
            if User.objects.filter(username=username).exists():
                raise serializers.ValidationError(
                    {"username": "A user with this username already exists."}
                )
            attrs["username"] = username
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        username = validated_data.pop("username", None)
        email = validated_data.pop("email", "")
        password = validated_data.pop("password", None)
        if "user" not in validated_data:
            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
                role="member",
                phone=validated_data.get("phone") or "",
            )
            validated_data["user"] = user
        member = super().create(validated_data)
        request = self.context.get("request")
        recorded_by = getattr(request, "user", None) if request and request.user.is_authenticated else None
        record_progress_snapshot(member, recorded_by=recorded_by, notes="Initial profile measurement")
        return member

    @transaction.atomic
    def update(self, instance, validated_data):
        validated_data.pop("username", None)
        validated_data.pop("password", None)
        email = validated_data.pop("email", None)
        if email is not None:
            instance.user.email = email
        if "phone" in validated_data:
            instance.user.phone = validated_data.get("phone") or ""
        if email is not None or "phone" in validated_data:
            instance.user.save()

        prev_weight = instance.weight
        prev_height = instance.height
        screening_touched = any(
            k in validated_data for k in ("injuries", "medical_conditions", "medications")
        )
        member = super().update(instance, validated_data)
        if screening_touched:
            member.health_screening_updated_at = timezone.now()
            member.save(update_fields=["health_screening_updated_at"])
        if member.weight is not None and (member.weight != prev_weight or member.height != prev_height):
            request = self.context.get("request")
            recorded_by = getattr(request, "user", None) if request and request.user.is_authenticated else None
            record_progress_snapshot(member, recorded_by=recorded_by)
        return member


class TrainerSerializer(serializers.ModelSerializer):
    username = serializers.CharField(write_only=True, required=False)
    email = serializers.EmailField(write_only=True, required=False, allow_blank=True)
    phone = serializers.CharField(write_only=True, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, min_length=6)
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all(), required=False)

    class Meta:
        model = Trainer
        fields = [
            "id",
            "user",
            "username",
            "email",
            "phone",
            "password",
            "specialization",
            "experience",
            "qualification",
            "salary",
            "availability",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["username"] = instance.user.username
        data["email"] = instance.user.email
        data["phone"] = instance.user.phone or ""
        agg = instance.reviews.aggregate(avg=Avg("rating"), count=Count("id"))
        data["average_rating"] = round(float(agg["avg"]), 2) if agg["avg"] is not None else None
        data["rating_count"] = agg["count"] or 0
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not (user and user.is_authenticated and user.role == "admin"):
            data.pop("salary", None)
        return data

    def validate(self, attrs):
        if self.instance is None and "user" not in attrs:
            username = (attrs.get("username") or "").strip()
            password = attrs.get("password") or ""
            if not username:
                raise serializers.ValidationError(
                    {"username": "Username is required when creating a new trainer."}
                )
            if not password:
                raise serializers.ValidationError(
                    {"password": "Password is required when creating a new trainer."}
                )
            if User.objects.filter(username=username).exists():
                raise serializers.ValidationError(
                    {"username": "A user with this username already exists."}
                )
            attrs["username"] = username
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        username = validated_data.pop("username", None)
        email = validated_data.pop("email", "")
        phone = validated_data.pop("phone", "")
        password = validated_data.pop("password", None)
        if "user" not in validated_data:
            user = User.objects.create_user(
                username=username,
                email=email,
                password=password,
                role="trainer",
                phone=phone,
            )
            validated_data["user"] = user
        return super().create(validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        validated_data.pop("username", None)
        validated_data.pop("password", None)
        email = validated_data.pop("email", None)
        phone = validated_data.pop("phone", None)
        if email is not None:
            instance.user.email = email
        if phone is not None:
            instance.user.phone = phone
        if email is not None or phone is not None:
            instance.user.save()
        return super().update(instance, validated_data)


class MembershipPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = MembershipPlan
        fields = "__all__"
        read_only_fields = ["created_at", "updated_at"]


class MembershipEnrollmentSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    plan_name = serializers.CharField(source="plan.name", read_only=True)
    plan_tier = serializers.CharField(source="plan.tier", read_only=True)
    plan_benefits = serializers.JSONField(source="plan.benefits", read_only=True)
    plan_price = serializers.DecimalField(
        source="plan.price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    duration_months = serializers.IntegerField(source="plan.duration_months", read_only=True)
    subtotal_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    gst_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    total_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    paid_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    due_amount = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = MembershipEnrollment
        fields = [
            "id",
            "member",
            "member_name",
            "plan",
            "plan_name",
            "plan_tier",
            "plan_benefits",
            "plan_price",
            "duration_months",
            "start_date",
            "end_date",
            "discount_amount",
            "gst_rate",
            "subtotal_amount",
            "gst_amount",
            "total_amount",
            "paid_amount",
            "due_amount",
            "renewed_from",
            "status",
            "frozen_from",
            "frozen_until",
            "freeze_reason",
            "created_at",
        ]
        read_only_fields = [
            "end_date",
            "renewed_from",
            "frozen_from",
            "frozen_until",
            "freeze_reason",
            "created_at",
        ]

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        is_admin = bool(user and user.is_authenticated and user.role == "admin")

        if self.instance is None:
            member = attrs["member"]
            plan = attrs["plan"]
            start_date = attrs["start_date"]
            if not member.is_active:
                raise serializers.ValidationError({"member": "Inactive members cannot be enrolled."})

            discount = Decimal(attrs.get("discount_amount") or 0)
            if not is_admin:
                attrs["discount_amount"] = Decimal("0.00")
                attrs.pop("gst_rate", None)
                attrs["status"] = "pending_payment"
            elif discount > plan.price:
                raise serializers.ValidationError(
                    {"discount_amount": "Discount cannot exceed plan price."}
                )

            end_date = start_date + relativedelta(months=plan.duration_months)
            sync_expired_enrollments(member=member)

            overlap_qs = MembershipEnrollment.objects.filter(
                member=member,
                status__in=["active", "pending_payment"],
                start_date__lte=end_date,
                end_date__gte=start_date,
            )
            if overlap_qs.exists():
                raise serializers.ValidationError(
                    {
                        "non_field_errors": (
                            "Member already has an active or pending enrollment overlapping this period. "
                            "Renew or cancel the existing enrollment first."
                        )
                    }
                )
            attrs["end_date"] = end_date
        return attrs

    def create(self, validated_data):
        if "end_date" not in validated_data:
            plan = validated_data["plan"]
            validated_data["end_date"] = validated_data["start_date"] + relativedelta(
                months=plan.duration_months
            )
        return super().create(validated_data)


class PaymentSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="enrollment.member.user.username", read_only=True)
    plan_name = serializers.CharField(source="enrollment.plan.name", read_only=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    enrollment_total = serializers.DecimalField(
        source="enrollment.total_amount",
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    enrollment_paid = serializers.DecimalField(
        source="enrollment.paid_amount",
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    enrollment_due = serializers.DecimalField(
        source="enrollment.due_amount",
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )

    class Meta:
        model = Payment
        fields = [
            "id",
            "enrollment",
            "member_name",
            "plan_name",
            "amount",
            "payment_method",
            "status",
            "transaction_id",
            "receipt_number",
            "gateway_provider",
            "gateway_order_id",
            "gateway_payment_id",
            "notes",
            "payment_date",
            "paid_at",
            "created_at",
            "enrollment_total",
            "enrollment_paid",
            "enrollment_due",
        ]
        read_only_fields = [
            "transaction_id",
            "receipt_number",
            "gateway_provider",
            "gateway_order_id",
            "gateway_payment_id",
            "payment_date",
            "paid_at",
            "created_at",
        ]

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        is_admin = bool(user and user.is_authenticated and user.role == "admin")

        if self.instance is None:
            enrollment = attrs["enrollment"]
            sync_expired_enrollments(member=enrollment.member)
            enrollment.refresh_from_db()

            if enrollment.status in {"expired", "cancelled"}:
                raise serializers.ValidationError(
                    {"enrollment": f"Cannot pay for a {enrollment.status} enrollment."}
                )

            due = enrollment.due_amount
            if due <= Decimal("0.00"):
                raise serializers.ValidationError(
                    {"enrollment": "This enrollment has no remaining due balance."}
                )

            requested_amount = attrs.get("amount")
            if requested_amount is None:
                attrs["amount"] = due
            else:
                requested_amount = Decimal(requested_amount)
                if requested_amount <= Decimal("0.00"):
                    raise serializers.ValidationError({"amount": "Payment amount must be greater than zero."})
                if requested_amount > due:
                    raise serializers.ValidationError(
                        {"amount": f"Payment amount cannot exceed remaining due balance ({due})."}
                    )
                attrs["amount"] = requested_amount.quantize(Decimal("0.01"))

            if not is_admin:
                attrs["status"] = "pending"
        else:
            if not is_admin:
                attrs.pop("status", None)
                attrs.pop("amount", None)
        return attrs


class ExerciseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Exercise
        fields = "__all__"


class NestedExerciseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Exercise
        fields = ["id", "name", "sets", "reps", "rest_seconds", "notes"]
        read_only_fields = ["id"]


class WorkoutPlanSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    trainer_name = serializers.CharField(source="trainer.user.username", read_only=True)
    trainer = serializers.PrimaryKeyRelatedField(queryset=Trainer.objects.all(), required=False)
    exercises = NestedExerciseSerializer(many=True, required=False)

    class Meta:
        model = WorkoutPlan
        fields = [
            "id",
            "trainer",
            "trainer_name",
            "member",
            "member_name",
            "title",
            "description",
            "created_at",
            "updated_at",
            "exercises",
        ]
        read_only_fields = ["created_at", "updated_at"]

    @transaction.atomic
    def create(self, validated_data):
        exercises_data = validated_data.pop("exercises", [])
        plan = super().create(validated_data)
        if exercises_data:
            Exercise.objects.bulk_create([
                Exercise(workout=plan, **exercise)
                for exercise in exercises_data
            ])
        return plan

    @transaction.atomic
    def update(self, instance, validated_data):
        exercises_data = validated_data.pop("exercises", None)
        plan = super().update(instance, validated_data)
        if exercises_data is not None:
            plan.exercises.all().delete()
            if exercises_data:
                Exercise.objects.bulk_create([
                    Exercise(workout=plan, **exercise)
                    for exercise in exercises_data
                ])
        return plan


class AttendanceSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)

    class Meta:
        model = Attendance
        fields = [
            "id",
            "member",
            "member_name",
            "date",
            "check_in",
            "check_out",
            "status",
        ]
        read_only_fields = ["date"]

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        is_member = bool(user and user.is_authenticated and user.role == "member")

        if self.instance is not None:
            if is_member:
                if "member" in attrs and attrs["member"] != self.instance.member:
                    raise serializers.ValidationError(
                        {"member": "Members cannot reassign attendance records."}
                    )
                if "check_in" in attrs and attrs["check_in"] != self.instance.check_in:
                    raise serializers.ValidationError(
                        {"check_in": "Members cannot edit their check-in time."}
                    )
                if "status" in attrs and attrs["status"] != self.instance.status:
                    raise serializers.ValidationError(
                        {"status": "Members cannot alter attendance status after recording."}
                    )

            check_in = attrs.get("check_in", self.instance.check_in)
            check_out = attrs.get("check_out", self.instance.check_out)
            if check_out is not None and check_in is not None and check_out <= check_in:
                raise serializers.ValidationError(
                    {"check_out": "Check-out time must be later than check-in time."}
                )
            return attrs

        member = attrs["member"]
        if not member.is_active:
            raise serializers.ValidationError({"member": "Inactive members cannot mark attendance."})

        status_value = attrs.get("status", "present")
        if status_value == "present" and get_active_enrollment(member) is None:
            raise serializers.ValidationError(
                {"member": "An active membership is required to check in."}
            )

        check_in = attrs.get("check_in")
        check_out = attrs.get("check_out")
        if check_out is not None and check_in is not None and check_out <= check_in:
            raise serializers.ValidationError(
                {"check_out": "Check-out time must be later than check-in time."}
            )
        return attrs


class DietMealSerializer(serializers.ModelSerializer):
    class Meta:
        model = DietMeal
        fields = ["id", "meal_type", "food", "quantity", "notes"]
        read_only_fields = ["id"]


class DietPlanSerializer(serializers.ModelSerializer):
    meals = DietMealSerializer(many=True, required=False)
    member_name = serializers.CharField(source="member.user.username", read_only=True)

    class Meta:
        model = DietPlan
        fields = [
            "id",
            "member",
            "member_name",
            "name",
            "goal",
            "description",
            "calories_target",
            "created_at",
            "updated_at",
            "meals",
        ]
        read_only_fields = ["created_at", "updated_at"]

    @transaction.atomic
    def create(self, validated_data):
        meals_data = validated_data.pop("meals", [])
        plan = super().create(validated_data)
        if meals_data:
            DietMeal.objects.bulk_create([
                DietMeal(diet_plan=plan, **meal)
                for meal in meals_data
            ])
        return plan

    @transaction.atomic
    def update(self, instance, validated_data):
        meals_data = validated_data.pop("meals", None)
        plan = super().update(instance, validated_data)
        if meals_data is not None:
            plan.meals.all().delete()
            if meals_data:
                DietMeal.objects.bulk_create([
                    DietMeal(diet_plan=plan, **meal)
                    for meal in meals_data
                ])
        return plan


class ProgressLogSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)

    class Meta:
        model = ProgressLog
        fields = [
            "id",
            "member",
            "member_name",
            "recorded_at",
            "weight",
            "height",
            "bmi",
            "body_fat_pct",
            "chest_cm",
            "waist_cm",
            "hips_cm",
            "arms_cm",
            "notes",
            "recorded_by",
            "created_at",
        ]
        read_only_fields = ["bmi", "recorded_by", "created_at"]


class AnnouncementSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = Announcement
        fields = [
            "id",
            "title",
            "message",
            "audience",
            "created_by",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = ["created_by", "created_at"]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "category",
            "title",
            "message",
            "is_read",
            "created_at",
        ]
        read_only_fields = ["category", "title", "message", "created_at"]


class GymSessionSerializer(serializers.ModelSerializer):
    trainer_name = serializers.CharField(source="trainer.user.username", read_only=True)
    booked_count = serializers.IntegerField(read_only=True)
    seats_left = serializers.IntegerField(read_only=True)
    waitlist_count = serializers.SerializerMethodField()
    my_booking_id = serializers.SerializerMethodField()
    my_booking_status = serializers.SerializerMethodField()
    my_waitlist_position = serializers.SerializerMethodField()

    class Meta:
        model = GymSession
        fields = [
            "id",
            "title",
            "session_type",
            "category",
            "trainer",
            "trainer_name",
            "date",
            "start_time",
            "end_time",
            "capacity",
            "booked_count",
            "seats_left",
            "waitlist_count",
            "location",
            "description",
            "status",
            "my_booking_id",
            "my_booking_status",
            "my_waitlist_position",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def _my_booking(self, instance):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated or user.role != "member":
            return None
        profile = getattr(user, "member_profile", None)
        if profile is None:
            return None
        return instance.bookings.filter(member=profile).first()

    def get_waitlist_count(self, instance):
        return instance.bookings.filter(status="waitlisted").count()

    def get_my_booking_id(self, instance):
        booking = self._my_booking(instance)
        return booking.id if booking and booking.status in ("booked", "attended", "waitlisted") else None

    def get_my_booking_status(self, instance):
        booking = self._my_booking(instance)
        return booking.status if booking else None

    def get_my_waitlist_position(self, instance):
        booking = self._my_booking(instance)
        if not booking or booking.status != "waitlisted":
            return None
        ahead = instance.bookings.filter(status="waitlisted", booked_at__lt=booking.booked_at).count()
        return ahead + 1

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})
        session_type = attrs.get("session_type", getattr(self.instance, "session_type", "group_class"))
        capacity = attrs.get("capacity", getattr(self.instance, "capacity", 12))
        if session_type == "personal_training" and capacity > 2:
            raise serializers.ValidationError(
                {"capacity": "1-on-1 Personal Training capacity should be 1 or 2."}
            )
        return attrs


class SessionBookingSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    session_title = serializers.CharField(source="session.title", read_only=True)
    session_date = serializers.DateField(source="session.date", read_only=True)
    session_start_time = serializers.TimeField(source="session.start_time", read_only=True)
    session_end_time = serializers.TimeField(source="session.end_time", read_only=True)
    session_location = serializers.CharField(source="session.location", read_only=True)
    trainer_name = serializers.CharField(source="session.trainer.user.username", read_only=True)

    class Meta:
        model = SessionBooking
        fields = [
            "id",
            "session",
            "session_title",
            "session_date",
            "session_start_time",
            "session_end_time",
            "session_location",
            "trainer_name",
            "member",
            "member_name",
            "status",
            "notes",
            "booked_at",
            "updated_at",
        ]
        read_only_fields = ["member", "booked_at", "updated_at"]


class CoachMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.username", read_only=True)
    sender_role = serializers.CharField(source="sender.role", read_only=True)
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    trainer_name = serializers.CharField(source="trainer.user.username", read_only=True)

    class Meta:
        model = CoachMessage
        fields = [
            "id",
            "member",
            "member_name",
            "trainer",
            "trainer_name",
            "sender",
            "sender_name",
            "sender_role",
            "body",
            "is_read",
            "created_at",
        ]
        read_only_fields = ["member", "trainer", "sender", "is_read", "created_at"]

    def validate_body(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Message body cannot be empty.")
        return cleaned


class WorkoutTemplateSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = WorkoutTemplate
        fields = [
            "id",
            "title",
            "goal",
            "fitness_level",
            "description",
            "exercises",
            "created_by",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = ["created_by", "created_at"]


class DietTemplateSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = DietTemplate
        fields = [
            "id",
            "name",
            "goal",
            "calories_target",
            "description",
            "meals",
            "created_by",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = ["created_by", "created_at"]


class CoachAdjustmentSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    trainer_name = serializers.CharField(source="trainer.user.username", read_only=True, default="")
    reviewed_by_name = serializers.CharField(source="reviewed_by.username", read_only=True, default="")

    class Meta:
        model = CoachAdjustment
        fields = [
            "id",
            "member",
            "member_name",
            "trainer",
            "trainer_name",
            "week_start",
            "week_end",
            "trigger_reason",
            "adjustment_type",
            "current_calories",
            "proposed_calories",
            "current_weekly_sets",
            "proposed_volume_delta_pct",
            "rationale",
            "status",
            "trainer_notes",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = [
            "member",
            "trainer",
            "week_start",
            "week_end",
            "trigger_reason",
            "adjustment_type",
            "current_calories",
            "current_weekly_sets",
            "rationale",
            "status",
            "reviewed_by",
            "reviewed_at",
            "created_at",
        ]


class WeeklyCoachSummarySerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)

    class Meta:
        model = WeeklyCoachSummary
        fields = [
            "id",
            "member",
            "member_name",
            "week_start",
            "week_end",
            "weight_start",
            "weight_end",
            "weight_delta",
            "attendance_count",
            "target_sessions",
            "summary_text",
            "sent_notification",
            "created_at",
        ]
        read_only_fields = fields


class FoodItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = FoodItem
        fields = [
            "id",
            "name",
            "category",
            "serving_description",
            "calories",
            "protein_g",
            "carbs_g",
            "fats_g",
            "is_vegetarian",
            "is_custom",
            "created_at",
        ]
        read_only_fields = ["is_custom", "created_at"]


class MealLogSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    diet_plan_name = serializers.CharField(source="diet_plan.name", read_only=True, default="")
    food_item_name = serializers.CharField(source="food_item.name", read_only=True, default="")

    class Meta:
        model = MealLog
        fields = [
            "id",
            "member",
            "member_name",
            "diet_plan",
            "diet_plan_name",
            "food_item",
            "food_item_name",
            "logged_date",
            "meal_type",
            "food_name",
            "quantity",
            "servings",
            "calories",
            "protein_g",
            "carbs_g",
            "fats_g",
            "notes",
            "created_at",
        ]
        read_only_fields = ["created_at"]
        extra_kwargs = {
            "member": {"required": False},
            "food_name": {"required": False, "allow_blank": True},
        }

    def validate(self, attrs):
        food_item = attrs.get("food_item") or getattr(self.instance, "food_item", None)
        servings = attrs.get("servings", getattr(self.instance, "servings", Decimal("1.00")))
        if servings <= 0:
            raise serializers.ValidationError({"servings": "Servings must be greater than zero."})
        if food_item is not None:
            if not (attrs.get("food_name") or "").strip():
                attrs["food_name"] = food_item.name
            if not (attrs.get("quantity") or "").strip():
                attrs["quantity"] = (
                    food_item.serving_description
                    if servings == Decimal("1.00")
                    else f"{servings} x {food_item.serving_description}"
                )
            if "calories" not in attrs:
                attrs["calories"] = int(round(Decimal(food_item.calories) * servings))
            for macro in ("protein_g", "carbs_g", "fats_g"):
                if macro not in attrs:
                    attrs[macro] = (Decimal(getattr(food_item, macro)) * servings).quantize(Decimal("0.1"))
        elif not (attrs.get("food_name") or getattr(self.instance, "food_name", "")).strip():
            raise serializers.ValidationError({"food_name": "Provide a food item or custom food name."})
        return attrs


class ExpenseSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.CharField(source="recorded_by.username", read_only=True, default="")

    class Meta:
        model = Expense
        fields = [
            "id",
            "title",
            "category",
            "amount",
            "expense_date",
            "notes",
            "recorded_by",
            "recorded_by_name",
            "created_at",
        ]
        read_only_fields = ["recorded_by", "created_at"]


class BadgeDefinitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BadgeDefinition
        fields = ["id", "slug", "title", "description", "icon", "threshold"]


class MemberBadgeSerializer(serializers.ModelSerializer):
    slug = serializers.CharField(source="badge.slug", read_only=True)
    title = serializers.CharField(source="badge.title", read_only=True)
    description = serializers.CharField(source="badge.description", read_only=True)
    icon = serializers.CharField(source="badge.icon", read_only=True)

    class Meta:
        model = MemberBadge
        fields = ["id", "badge", "slug", "title", "description", "icon", "earned_at"]


class GymChallengeSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.username", read_only=True, default="")
    participants_count = serializers.SerializerMethodField()
    joined = serializers.SerializerMethodField()
    my_progress = serializers.SerializerMethodField()
    completed = serializers.SerializerMethodField()

    class Meta:
        model = GymChallenge
        fields = [
            "id",
            "title",
            "description",
            "metric",
            "target_value",
            "start_date",
            "end_date",
            "is_active",
            "created_by",
            "created_by_name",
            "participants_count",
            "joined",
            "my_progress",
            "completed",
            "created_at",
        ]
        read_only_fields = ["created_by", "created_at"]

    def _entry(self, instance):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated or user.role != "member":
            return None
        profile = getattr(user, "member_profile", None)
        if profile is None:
            return None
        return instance.participants.filter(member=profile).first()

    def get_participants_count(self, instance):
        return instance.participants.count()

    def get_joined(self, instance):
        return self._entry(instance) is not None

    def get_my_progress(self, instance):
        entry = self._entry(instance)
        return entry.progress_value if entry else 0

    def get_completed(self, instance):
        entry = self._entry(instance)
        return entry.completed if entry else False


class TrainerReviewSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    trainer_name = serializers.CharField(source="trainer.user.username", read_only=True)

    class Meta:
        model = TrainerReview
        fields = [
            "id",
            "member",
            "member_name",
            "trainer",
            "trainer_name",
            "rating",
            "communication_score",
            "punctuality_score",
            "knowledge_score",
            "feedback",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["member", "created_at", "updated_at"]

    def validate(self, attrs):
        for field in ("rating", "communication_score", "punctuality_score", "knowledge_score"):
            if field in attrs and not (1 <= int(attrs[field]) <= 5):
                raise serializers.ValidationError({field: "Score must be between 1 and 5."})
        return attrs


class ProgressPhotoSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = ProgressPhoto
        fields = ["id", "member", "member_name", "image", "image_url", "caption", "taken_at", "created_at"]
        read_only_fields = ["member", "created_at"]

    def get_image_url(self, instance):
        if not instance.image:
            return ""
        request = self.context.get("request")
        url = instance.image.url
        return request.build_absolute_uri(url) if request else url


class MemberGoalSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)

    class Meta:
        model = MemberGoal
        fields = [
            "id",
            "member",
            "member_name",
            "title",
            "goal_type",
            "current_value",
            "target_value",
            "unit",
            "target_date",
            "status",
            "completed_at",
            "created_at",
        ]
        read_only_fields = ["member", "completed_at", "created_at"]


class WorkoutLogSerializer(serializers.ModelSerializer):
    member_name = serializers.CharField(source="member.user.username", read_only=True)
    workout_plan_title = serializers.CharField(source="workout_plan.title", read_only=True, default="")

    class Meta:
        model = WorkoutLog
        fields = [
            "id",
            "member",
            "member_name",
            "workout_plan",
            "workout_plan_title",
            "exercise",
            "exercise_name",
            "logged_date",
            "sets_completed",
            "reps_completed",
            "weight_kg",
            "estimated_1rm",
            "is_pr",
            "notes",
            "created_at",
        ]
        read_only_fields = ["estimated_1rm", "is_pr", "created_at"]
        extra_kwargs = {
            "member": {"required": False},
            "exercise_name": {"required": False, "allow_blank": True},
        }

    def validate(self, attrs):
        exercise = attrs.get("exercise") or getattr(self.instance, "exercise", None)
        if exercise is not None:
            if not (attrs.get("exercise_name") or "").strip():
                attrs["exercise_name"] = exercise.name
            if not attrs.get("workout_plan"):
                attrs["workout_plan"] = exercise.workout
        name = (attrs.get("exercise_name") or getattr(self.instance, "exercise_name", "")).strip()
        if not name:
            raise serializers.ValidationError({"exercise_name": "Exercise name is required."})
        attrs["exercise_name"] = name
        return attrs

