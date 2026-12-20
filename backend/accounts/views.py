import csv
from datetime import date, datetime, timedelta
from decimal import Decimal
import io
import uuid

from dateutil.relativedelta import relativedelta
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ObjectDoesNotExist
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncMonth
from django.http import HttpResponse
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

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
from .permissions import IsAdmin, IsAdminOrTrainer
from .serializers import (
    AnnouncementSerializer,
    AttendanceSerializer,
    BadgeDefinitionSerializer,
    CoachAdjustmentSerializer,
    CoachMessageSerializer,
    DietPlanSerializer,
    DietTemplateSerializer,
    ExerciseSerializer,
    ExpenseSerializer,
    FoodItemSerializer,
    GymChallengeSerializer,
    GymSessionSerializer,
    LoginSerializer,
    MealLogSerializer,
    MemberBadgeSerializer,
    MemberGoalSerializer,
    MemberSerializer,
    MembershipEnrollmentSerializer,
    MembershipPlanSerializer,
    NotificationSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PaymentSerializer,
    ProgressLogSerializer,
    ProgressPhotoSerializer,
    RegisterSerializer,
    SessionBookingSerializer,
    TrainerReviewSerializer,
    TrainerSerializer,
    WeeklyCoachSummarySerializer,
    WorkoutLogSerializer,
    WorkoutPlanSerializer,
    WorkoutTemplateSerializer,
    record_progress_snapshot,
)
from .services.adaptive_coach import apply_coach_adjustment, run_weekly_coach_sweep
from .services.engagement import evaluate_member_badges, promote_next_waitlisted
from .services.pdf_reports import build_report_pdf
from .services.retention import build_retention_dashboard, send_retention_reminder
from .services.ai_recommender import recommend_diet_with_ai, recommend_workout_with_ai
from .services.membership import (
    freeze_enrollment,
    get_active_enrollment,
    get_frozen_enrollment,
    sync_expired_enrollments,
    unfreeze_enrollment,
)
from .services.notifications import (
    broadcast_announcement,
    create_notification,
    generate_expiry_reminders,
)
from .services.razorpay_gateway import (
    RazorpayGatewayError,
    create_razorpay_order,
    is_razorpay_configured,
    verify_checkout_signature,
    verify_webhook_signature,
)


def _related(user, name):
    try:
        return getattr(user, name)
    except ObjectDoesNotExist:
        return None


def _trainer_owns_member(user, member):
    if user.role == "admin":
        return True
    if user.role == "trainer":
        trainer = _related(user, "trainer_profile")
        return bool(trainer and member.assigned_trainer_id == trainer.id)
    return False


def _latest_only_queryset(queryset):
    """Restrict a pre-ordered queryset to its single most recent row."""
    latest_id = queryset.values_list("id", flat=True).first()
    if latest_id is None:
        return queryset.none()
    return queryset.filter(pk=latest_id)


def _sync_member_latest_measurements(member):
    """Keep Member weight/height aligned with their newest progress entry."""
    latest = member.progress_logs.order_by("-recorded_at", "-id").first()
    if latest is None:
        return
    update_fields = ["weight"]
    member.weight = latest.weight
    if latest.height is not None:
        member.height = latest.height
        update_fields.append("height")
    member.save(update_fields=update_fields)


def _metric_delta(logs, attr):
    vals = [getattr(item, attr) for item in logs if getattr(item, attr) is not None]
    if len(vals) < 2:
        return None
    return str((vals[-1] - vals[0]).quantize(Decimal("0.01")))


def _attendance_progress_stats(member):
    """Compute attendance totals and daily streak metrics for a member."""
    if member is None:
        return None
    unique_dates = sorted(
        set(
            Attendance.objects.filter(member=member, status="present")
            .values_list("date", flat=True)
        )
    )
    if not unique_dates:
        return {
            "total_present": 0,
            "last_30_days": 0,
            "current_streak": 0,
            "best_streak": 0,
        }

    today = timezone.localdate()
    cutoff_30 = today - timedelta(days=29)
    last_30_days = sum(1 for d in unique_dates if d >= cutoff_30)

    best_streak = 1
    run = 1
    for i in range(1, len(unique_dates)):
        if (unique_dates[i] - unique_dates[i - 1]).days == 1:
            run += 1
            if run > best_streak:
                best_streak = run
        else:
            run = 1

    current_streak = 0
    if (today - unique_dates[-1]).days <= 1:
        current_streak = 1
        for i in range(len(unique_dates) - 1, 0, -1):
            if (unique_dates[i] - unique_dates[i - 1]).days == 1:
                current_streak += 1
            else:
                break

    return {
        "total_present": len(unique_dates),
        "last_30_days": last_30_days,
        "current_streak": current_streak,
        "best_streak": best_streak,
    }


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data["user"]
        refresh = RefreshToken.for_user(user)
        member = _related(user, "member_profile")
        if member is not None:
            generate_expiry_reminders(member=member)
        trainer = _related(user, "trainer_profile")

        return Response({
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "role": user.role,
            "username": user.username,
            "user_id": user.id,
            "member_id": member.id if member else None,
            "trainer_id": trainer.id if trainer else None,
        })


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"message": "Password changed successfully."})


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = (serializer.validated_data.get("email") or "").strip()
        username = (serializer.validated_data.get("username") or "").strip()

        user = None
        if username:
            user = User.objects.filter(username=username, is_active=True).first()
        elif email:
            user = User.objects.filter(email=email, is_active=True).first()

        if user and user.email:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            send_mail(
                subject="FitSphere Password Reset",
                message=f"Use uid={uid} and token={token} to reset your FitSphere password.",
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )

        return Response({
            "message": "If a matching active account exists, password reset instructions have been sent."
        })


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"message": "Password has been reset successfully."})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(self._payload(request))

    def patch(self, request):
        user = request.user
        data = request.data

        for field in ("email", "phone", "first_name", "last_name"):
            if field in data:
                setattr(user, field, data.get(field) or "")
        user.save()

        if user.role == "member":
            member = _related(user, "member_profile")
            if member is None:
                raise PermissionDenied("This account has no member profile yet.")
            prev_weight = member.weight
            prev_height = member.height
            screening_fields = ("injuries", "medical_conditions", "medications")
            screening_touched = any(f in data for f in screening_fields)
            for field in (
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
            ):
                if field in data:
                    setattr(member, field, data.get(field) or None)
            for field in screening_fields:
                if field in data:
                    setattr(member, field, (data.get(field) or "").strip())
            if screening_touched:
                member.health_screening_updated_at = timezone.now()
            member.save()
            if member.weight is not None and (member.weight != prev_weight or member.height != prev_height):
                record_progress_snapshot(member, recorded_by=user)

        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                raise PermissionDenied("This account has no trainer profile yet.")
            for field in ("specialization", "qualification", "experience", "availability"):
                if field in data:
                    setattr(trainer, field, data.get(field))
            trainer.save()

        return Response(self._payload(request))

    def _payload(self, request):
        user = request.user
        member = _related(user, "member_profile")
        trainer = _related(user, "trainer_profile")
        if member is not None:
            generate_expiry_reminders(member=member)
        return {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "phone": user.phone,
            "role": user.role,
            "member": MemberSerializer(member, context={"request": request}).data if member else None,
            "trainer": TrainerSerializer(trainer, context={"request": request}).data if trainer else None,
        }


class MemberViewSet(viewsets.ModelViewSet):
    serializer_class = MemberSerializer
    queryset = Member.objects.select_related("user", "assigned_trainer__user").order_by("id")
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["user__username", "phone", "goal"]
    ordering_fields = ["age", "weight", "join_date"]
    filterset_fields = ["gender", "goal", "assigned_trainer", "is_active"]

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS", "PUT", "PATCH") or getattr(self, "action", None) == "regenerate_qr":
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        include_inactive = self.request.query_params.get("include_inactive") == "true"

        if user.role == "member":
            return queryset.filter(user=user, is_active=True)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                return queryset.none()
            return queryset.filter(assigned_trainer=trainer, is_active=True)
        if not include_inactive and self.action == "list":
            return queryset.filter(is_active=True)
        return queryset

    def perform_update(self, serializer):
        user = self.request.user
        instance = serializer.instance
        if user.role == "admin":
            serializer.save(user=instance.user)
            return
        if user.role == "member" and instance.user_id == user.id:
            serializer.save(user=instance.user, assigned_trainer=instance.assigned_trainer)
            return
        raise PermissionDenied("You can only update your own member profile.")

    def perform_destroy(self, instance):
        if self.request.user.role != "admin":
            raise PermissionDenied("Only an admin can remove members.")
        instance.is_active = False
        instance.save(update_fields=["is_active"])
        if instance.user.is_active:
            instance.user.is_active = False
            instance.user.save(update_fields=["is_active"])

    @action(detail=True, methods=["post"], url_path="assign-trainer", permission_classes=[IsAdmin])
    def assign_trainer(self, request, pk=None):
        member = self.get_object()
        trainer_id = request.data.get("trainer_id")
        if trainer_id in (None, ""):
            member.assigned_trainer = None
        else:
            try:
                member.assigned_trainer = Trainer.objects.get(id=trainer_id)
            except Trainer.DoesNotExist:
                raise ValidationError({"trainer_id": "Trainer not found."})
        member.save(update_fields=["assigned_trainer"])
        if member.assigned_trainer is not None:
            create_notification(
                member.user,
                category="trainer",
                title="Trainer Assigned",
                message=f"Coach {member.assigned_trainer.user.username} is now your assigned trainer.",
            )
            create_notification(
                member.assigned_trainer.user,
                category="trainer",
                title="New Member Assigned",
                message=f"Member {member.user.username} has been assigned to your coaching roster.",
            )
        return Response(self.get_serializer(member).data)

    @action(detail=True, methods=["post"], url_path="regenerate-qr", permission_classes=[IsAuthenticated])
    def regenerate_qr(self, request, pk=None):
        member = self.get_object()
        if request.user.role != "admin" and member.user_id != request.user.id:
            raise PermissionDenied("You can only regenerate your own QR pass.")
        member.qr_token = uuid.uuid4()
        member.save(update_fields=["qr_token"])
        return Response(self.get_serializer(member).data)


class TrainerListCreateView(generics.ListCreateAPIView):
    queryset = Trainer.objects.select_related("user").order_by("id")
    serializer_class = TrainerSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAdmin()]
        return [IsAuthenticated()]


class TrainerDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Trainer.objects.select_related("user")
    serializer_class = TrainerSerializer

    def get_permissions(self):
        if self.request.method == "DELETE":
            return [IsAdmin()]
        return [IsAuthenticated()]

    def perform_update(self, serializer):
        user = self.request.user
        instance = serializer.instance
        if user.role == "admin":
            serializer.save()
            return
        if user.role == "trainer" and instance.user_id == user.id:
            serializer.save(salary=instance.salary, user=instance.user)
            return
        raise PermissionDenied("You can only update your own trainer profile.")


class MembershipPlanViewSet(viewsets.ModelViewSet):
    queryset = MembershipPlan.objects.order_by("id")
    serializer_class = MembershipPlanSerializer

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return [IsAdmin()]


class MembershipEnrollmentViewSet(viewsets.ModelViewSet):
    serializer_class = MembershipEnrollmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        sync_expired_enrollments()
        queryset = MembershipEnrollment.objects.select_related(
            "member__user", "plan"
        ).prefetch_related("payments").order_by("-created_at")
        user = self.request.user
        if user.role == "member":
            return queryset.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return queryset.filter(member__assigned_trainer=trainer) if trainer else queryset.none()
        return queryset

    def perform_create(self, serializer):
        self._guard_member(serializer.validated_data["member"])
        serializer.save()

    def perform_update(self, serializer):
        if self.request.user.role != "admin":
            raise PermissionDenied("Only an admin can change enrollment records.")
        serializer.save()

    def perform_destroy(self, instance):
        if self.request.user.role != "admin":
            raise PermissionDenied("Only an admin can delete an enrollment.")
        instance.delete()

    @action(detail=True, methods=["post"], url_path="renew")
    def renew(self, request, pk=None):
        existing = self.get_object()
        self._guard_member(existing.member)
        sync_expired_enrollments(member=existing.member)
        existing.refresh_from_db()

        plan_id = request.data.get("plan")
        if plan_id:
            try:
                plan = MembershipPlan.objects.get(id=plan_id, active=True)
            except MembershipPlan.DoesNotExist:
                raise ValidationError({"plan": "Selected membership plan does not exist or is inactive."})
        else:
            plan = existing.plan

        today = timezone.localdate()
        start_date = max(today, existing.end_date + timedelta(days=1))
        end_date = start_date + relativedelta(months=plan.duration_months)

        if MembershipEnrollment.objects.filter(
            member=existing.member,
            status__in=["active", "pending_payment"],
            start_date__lte=end_date,
            end_date__gte=start_date,
        ).exists():
            raise ValidationError("A renewal or upcoming enrollment already exists for this period.")

        is_admin = request.user.role == "admin"
        requested_status = request.data.get("status") if is_admin else "pending_payment"
        if requested_status not in {"pending_payment", "active"}:
            requested_status = "pending_payment"

        renewal = MembershipEnrollment.objects.create(
            member=existing.member,
            plan=plan,
            start_date=start_date,
            end_date=end_date,
            renewed_from=existing,
            status=requested_status,
        )
        return Response(
            self.get_serializer(renewal).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="freeze", permission_classes=[IsAdmin])
    def freeze(self, request, pk=None):
        enrollment = self.get_object()
        sync_expired_enrollments(member=enrollment.member)
        enrollment.refresh_from_db()
        if enrollment.status != "active":
            raise ValidationError({"detail": "Only active memberships can be frozen."})

        frozen_from_raw = request.data.get("frozen_from")
        frozen_until_raw = request.data.get("frozen_until")
        reason = (request.data.get("reason") or "").strip()

        frozen_from = timezone.localdate()
        if frozen_from_raw:
            try:
                frozen_from = date.fromisoformat(str(frozen_from_raw))
            except ValueError as exc:
                raise ValidationError({"frozen_from": "Use YYYY-MM-DD."}) from exc

        frozen_until = None
        if frozen_until_raw:
            try:
                frozen_until = date.fromisoformat(str(frozen_until_raw))
            except ValueError as exc:
                raise ValidationError({"frozen_until": "Use YYYY-MM-DD."}) from exc
            if frozen_until < frozen_from:
                raise ValidationError({"frozen_until": "Freeze end date cannot be before start date."})

        freeze_enrollment(enrollment, frozen_from=frozen_from, frozen_until=frozen_until, reason=reason)
        until_text = f"until {frozen_until.isoformat()}" if frozen_until else "open-ended"
        create_notification(
            enrollment.member.user,
            category="membership",
            title="Membership Frozen",
            message=f"Your {enrollment.plan.name} membership is frozen ({until_text}).",
        )
        return Response(self.get_serializer(enrollment).data)

    @action(detail=True, methods=["post"], url_path="unfreeze", permission_classes=[IsAdmin])
    def unfreeze(self, request, pk=None):
        enrollment = self.get_object()
        if enrollment.status != "frozen":
            raise ValidationError({"detail": "This enrollment is not currently frozen."})
        unfreeze_enrollment(enrollment)
        create_notification(
            enrollment.member.user,
            category="membership",
            title="Membership Resumed",
            message=f"Your {enrollment.plan.name} membership is active again (valid until {enrollment.end_date.isoformat()}).",
        )
        return Response(self.get_serializer(enrollment).data)

    def _guard_member(self, member):
        user = self.request.user
        if user.role == "member":
            profile = _related(user, "member_profile")
            if profile is None or member.id != profile.id:
                raise PermissionDenied("You can only enroll your own member profile.")
        elif user.role == "trainer":
            raise PermissionDenied("Trainers cannot create or renew member enrollments.")


class PaymentViewSet(viewsets.ModelViewSet):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = Payment.objects.select_related(
            "enrollment__member__user", "enrollment__plan"
        ).order_by("-created_at")
        if self.request.user.role == "member":
            return queryset.filter(enrollment__member__user=self.request.user)
        if self.request.user.role == "trainer":
            return queryset.none()
        return queryset

    def perform_create(self, serializer):
        enrollment = serializer.validated_data["enrollment"]
        user = self.request.user
        if user.role == "trainer":
            raise PermissionDenied("Trainers cannot record payments.")
        if user.role == "member":
            profile = _related(user, "member_profile")
            if profile is None or enrollment.member_id != profile.id:
                raise PermissionDenied("You can only pay for your own enrollment.")
        serializer.save()

    def perform_update(self, serializer):
        if self.request.user.role != "admin":
            raise PermissionDenied("Only an admin can edit payments.")
        serializer.save()

    def perform_destroy(self, instance):
        if self.request.user.role != "admin":
            raise PermissionDenied("Only an admin can delete payments.")
        instance.delete()

    @action(detail=False, methods=["get"], url_path="pending-dues", permission_classes=[IsAdmin])
    def pending_dues(self, request):
        sync_expired_enrollments()
        rows = []
        total_due = Decimal("0.00")
        qs = (
            MembershipEnrollment.objects.select_related("member__user", "plan")
            .prefetch_related("payments")
            .exclude(status="cancelled")
            .order_by("end_date", "-id")
        )
        for en in qs:
            due = en.due_amount
            if due > Decimal("0.00"):
                total_due += due
                rows.append({
                    "enrollment_id": en.id,
                    "member_id": en.member_id,
                    "member_name": en.member.user.username,
                    "plan_name": en.plan.name,
                    "status": en.status,
                    "start_date": en.start_date.isoformat(),
                    "end_date": en.end_date.isoformat(),
                    "total_amount": str(en.total_amount),
                    "paid_amount": str(en.paid_amount),
                    "due_amount": str(due),
                })
        return Response({
            "count": len(rows),
            "total_due": str(total_due.quantize(Decimal("0.01"))),
            "results": rows,
        })

    @action(detail=True, methods=["post"], url_path="mark-paid", permission_classes=[IsAdmin])
    def mark_paid(self, request, pk=None):
        payment = self.get_object()
        if payment.status == "paid":
            return Response(self.get_serializer(payment).data)
        payment.status = "paid"
        if request.data.get("transaction_id"):
            payment.transaction_id = str(request.data["transaction_id"]).strip()
        if request.data.get("notes"):
            payment.notes = str(request.data["notes"]).strip()
        payment.save()
        create_notification(
            payment.enrollment.member.user,
            category="payment",
            title="Payment Approved",
            message=(
                f"Your ₹{payment.amount} payment for {payment.enrollment.plan.name} is verified. "
                f"Receipt: {payment.receipt_number}."
            ),
        )
        return Response(self.get_serializer(payment).data)

    @action(detail=True, methods=["get"], url_path="receipt")
    def receipt(self, request, pk=None):
        payment = self.get_object()
        enrollment = payment.enrollment
        return Response({
            "receipt_number": payment.receipt_number,
            "transaction_id": payment.transaction_id,
            "status": payment.status,
            "member": enrollment.member.user.username,
            "plan": enrollment.plan.name,
            "plan_tier": enrollment.plan.tier,
            "payment_method": payment.payment_method,
            "payment_date": payment.payment_date,
            "paid_at": payment.paid_at,
            "subtotal_amount": enrollment.subtotal_amount,
            "discount_amount": enrollment.discount_amount,
            "gst_rate": enrollment.gst_rate,
            "gst_amount": enrollment.gst_amount,
            "total_amount": enrollment.total_amount,
            "amount_paid": payment.amount,
            "enrollment_paid_amount": enrollment.paid_amount,
            "due_remaining": enrollment.due_amount,
        })

    def _capture_gateway_payment(self, payment_id, *, gateway_payment_id, signature=""):
        with transaction.atomic():
            locked = Payment.objects.select_for_update().get(pk=payment_id)
            if locked.status == "paid":
                return locked, False
            locked.status = "paid"
            locked.gateway_provider = "razorpay"
            if gateway_payment_id:
                locked.gateway_payment_id = gateway_payment_id
                locked.transaction_id = gateway_payment_id
            if signature:
                locked.gateway_signature = signature
            locked.save()
        create_notification(
            locked.enrollment.member.user,
            category="payment",
            title="Online Payment Confirmed",
            message=(
                f"Your ₹{locked.amount} online payment for {locked.enrollment.plan.name} "
                f"succeeded. Receipt: {locked.receipt_number}."
            ),
            dedupe_key=f"rzp-paid-{locked.id}",
        )
        return locked, True

    @action(detail=False, methods=["get"], url_path="gateway-config", permission_classes=[IsAuthenticated])
    def gateway_config(self, request):
        enabled = is_razorpay_configured()
        return Response({
            "provider": "razorpay",
            "enabled": enabled,
            "key_id": settings.RAZORPAY_KEY_ID if enabled else "",
            "currency": "INR",
        })

    @action(detail=False, methods=["post"], url_path="create-order", permission_classes=[IsAuthenticated])
    def create_order(self, request):
        user = request.user
        if user.role == "trainer":
            raise PermissionDenied("Trainers cannot initiate membership payments.")

        enrollment_id = request.data.get("enrollment")
        if not enrollment_id:
            raise ValidationError({"enrollment": "Enrollment ID is required."})

        enrollment = MembershipEnrollment.objects.select_related(
            "member__user", "plan"
        ).filter(id=enrollment_id).first()
        if enrollment is None:
            raise ValidationError({"enrollment": "Enrollment not found."})

        if user.role == "member":
            profile = _related(user, "member_profile")
            if profile is None or enrollment.member_id != profile.id:
                raise PermissionDenied("You can only pay for your own enrollment.")

        sync_expired_enrollments(member=enrollment.member)
        enrollment.refresh_from_db()
        if enrollment.status in {"expired", "cancelled"}:
            raise ValidationError({"enrollment": f"Cannot pay for a {enrollment.status} enrollment."})

        due = enrollment.due_amount
        if due <= Decimal("0.00"):
            raise ValidationError({"enrollment": "This enrollment has no remaining due balance."})

        raw_amount = request.data.get("amount")
        if raw_amount in (None, ""):
            amount = due
        else:
            try:
                amount = Decimal(str(raw_amount)).quantize(Decimal("0.01"))
            except Exception:
                raise ValidationError({"amount": "Enter a valid numeric amount."})
            if amount <= Decimal("0.00"):
                raise ValidationError({"amount": "Amount must be greater than zero."})
            if amount > due:
                raise ValidationError({"amount": f"Amount cannot exceed due balance ({due})."})

        if not is_razorpay_configured():
            return Response(
                {
                    "detail": (
                        "Online Razorpay checkout is not configured yet. Add RAZORPAY_KEY_ID "
                        "and RAZORPAY_KEY_SECRET in backend .env, or use Cash/Counter UPI for admin approval."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        receipt_tag = f"ENR-{enrollment.id}-{uuid.uuid4().hex[:6].upper()}"
        try:
            order = create_razorpay_order(
                amount_inr=amount,
                receipt_tag=receipt_tag,
                notes={
                    "enrollment_id": str(enrollment.id),
                    "member": enrollment.member.user.username,
                    "plan": enrollment.plan.name,
                },
            )
        except RazorpayGatewayError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        payment = Payment.objects.create(
            enrollment=enrollment,
            amount=amount,
            payment_method="razorpay",
            status="pending",
            gateway_provider="razorpay",
            gateway_order_id=order["id"],
            notes=f"Razorpay order {order['id']}",
        )
        return Response(
            {
                "payment_id": payment.id,
                "order_id": order["id"],
                "amount": order["amount"],
                "amount_inr": str(payment.amount),
                "currency": order.get("currency", "INR"),
                "key_id": settings.RAZORPAY_KEY_ID,
                "plan_name": enrollment.plan.name,
                "prefill": {
                    "name": enrollment.member.user.username,
                    "email": enrollment.member.user.email or "",
                    "contact": enrollment.member.phone or "",
                },
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["post"], url_path="verify-order", permission_classes=[IsAuthenticated])
    def verify_order(self, request):
        order_id = str(request.data.get("razorpay_order_id") or "").strip()
        payment_id = str(request.data.get("razorpay_payment_id") or "").strip()
        signature = str(request.data.get("razorpay_signature") or "").strip()
        if not order_id or not payment_id or not signature:
            raise ValidationError(
                {"detail": "razorpay_order_id, razorpay_payment_id, and razorpay_signature are required."}
            )

        payment = Payment.objects.select_related("enrollment__member__user").filter(
            gateway_order_id=order_id
        ).first()
        if payment is None:
            return Response({"detail": "Matching Razorpay order was not found."}, status=status.HTTP_404_NOT_FOUND)

        if request.user.role == "member":
            profile = _related(request.user, "member_profile")
            if profile is None or payment.enrollment.member_id != profile.id:
                raise PermissionDenied("You cannot verify another member's payment.")
        elif request.user.role != "admin":
            raise PermissionDenied("Not authorized to verify payments.")

        if not verify_checkout_signature(
            order_id=order_id,
            payment_id=payment_id,
            signature=signature,
        ):
            raise ValidationError({"detail": "Payment signature verification failed."})

        captured, _ = self._capture_gateway_payment(
            payment.id,
            gateway_payment_id=payment_id,
            signature=signature,
        )
        return Response(self.get_serializer(captured).data)

    @action(detail=False, methods=["post"], url_path="webhook", permission_classes=[AllowAny])
    def webhook(self, request):
        signature_header = request.META.get("HTTP_X_RAZORPAY_SIGNATURE", "")
        if not getattr(settings, "RAZORPAY_WEBHOOK_SECRET", ""):
            return Response({"detail": "Webhook secret not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if not verify_webhook_signature(raw_body=request.body, signature_header=signature_header):
            return Response({"detail": "Invalid webhook signature."}, status=status.HTTP_400_BAD_REQUEST)

        event = request.data.get("event")
        if event == "payment.captured":
            entity = (request.data.get("payload") or {}).get("payment", {}).get("entity", {})
            order_id = entity.get("order_id")
            rzp_payment_id = entity.get("id")
            if order_id:
                payment = Payment.objects.filter(gateway_order_id=order_id).first()
                if payment is not None:
                    self._capture_gateway_payment(
                        payment.id,
                        gateway_payment_id=rzp_payment_id or "",
                    )
        return Response({"received": True})


class ExerciseViewSet(viewsets.ModelViewSet):
    serializer_class = ExerciseSerializer

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return [IsAdminOrTrainer()]

    def get_queryset(self):
        queryset = Exercise.objects.select_related(
            "workout__trainer__user", "workout__member__user"
        ).order_by("id")
        user = self.request.user
        if user.role == "member":
            return queryset.filter(workout__member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return queryset.filter(workout__trainer=trainer) if trainer else queryset.none()
        return queryset

    def _guard_workout_owner(self, workout):
        user = self.request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or workout.trainer_id != trainer.id:
                raise PermissionDenied("You can only modify exercises on your own workout plans.")

    def perform_create(self, serializer):
        self._guard_workout_owner(serializer.validated_data["workout"])
        serializer.save()

    def perform_update(self, serializer):
        self._guard_workout_owner(serializer.instance.workout)
        if "workout" in serializer.validated_data:
            self._guard_workout_owner(serializer.validated_data["workout"])
        serializer.save()

    def perform_destroy(self, instance):
        self._guard_workout_owner(instance.workout)
        instance.delete()


class WorkoutPlanViewSet(viewsets.ModelViewSet):
    serializer_class = WorkoutPlanSerializer

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return [IsAdminOrTrainer()]

    def get_queryset(self):
        queryset = WorkoutPlan.objects.select_related(
            "member__user", "trainer__user"
        ).prefetch_related("exercises").order_by("-created_at", "-id")
        user = self.request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return queryset.filter(trainer=trainer) if trainer else queryset.none()
        if user.role == "member":
            return _latest_only_queryset(queryset.filter(member__user=user))
        return queryset

    def perform_create(self, serializer):
        user = self.request.user
        member = serializer.validated_data["member"]
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                raise PermissionDenied("This account has no trainer profile yet.")
            if member.assigned_trainer_id != trainer.id:
                raise PermissionDenied("You can only create workout plans for your assigned members.")
            plan = serializer.save(trainer=trainer)
        else:
            plan = serializer.save()
        create_notification(
            plan.member.user,
            category="workout",
            title="New Workout Plan Assigned",
            message=f'Your workout routine "{plan.title}" is now ready in My Workout.',
        )

    def perform_update(self, serializer):
        user = self.request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or serializer.instance.trainer_id != trainer.id:
                raise PermissionDenied("You can only update your own workout plans.")
            member = serializer.validated_data.get("member", serializer.instance.member)
            if member.assigned_trainer_id != trainer.id:
                raise PermissionDenied("You can only assign workouts to your assigned members.")
            serializer.save(trainer=trainer)
            return
        serializer.save()

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or instance.trainer_id != trainer.id:
                raise PermissionDenied("You can only delete your own workout plans.")
        instance.delete()


class AttendanceViewSet(viewsets.ModelViewSet):
    serializer_class = AttendanceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = Attendance.objects.select_related("member__user").order_by("-date", "-id")
        user = self.request.user
        if user.role == "member":
            return queryset.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return queryset.filter(member__assigned_trainer=trainer) if trainer else queryset.none()
        return queryset

    def perform_create(self, serializer):
        member = serializer.validated_data["member"]
        user = self.request.user
        if user.role == "member":
            profile = _related(user, "member_profile")
            if profile is None or member.id != profile.id:
                raise PermissionDenied("You can only mark your own attendance.")
        elif user.role == "trainer" and not _trainer_owns_member(user, member):
            raise PermissionDenied("You can only mark attendance for your assigned members.")
        serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        if user.role == "member" and serializer.instance.member.user_id != user.id:
            raise PermissionDenied("You can only update your own attendance.")
        if user.role == "trainer" and not _trainer_owns_member(user, serializer.instance.member):
            raise PermissionDenied("You can only update attendance for your assigned members.")
        serializer.save()

    def perform_destroy(self, instance):
        if self.request.user.role != "admin":
            raise PermissionDenied("Only an admin can delete attendance records.")
        instance.delete()

    @action(detail=False, methods=["post"], url_path="qr-scan", permission_classes=[IsAdminOrTrainer])
    def qr_scan(self, request):
        raw_code = str(
            request.data.get("qr_code")
            or request.data.get("qr_token")
            or request.data.get("token")
            or ""
        ).strip()
        prefix = "FITSPHERE-MEMBER:"
        if raw_code.upper().startswith(prefix):
            raw_code = raw_code[len(prefix):].strip()

        try:
            parsed_uuid = uuid.UUID(raw_code)
        except (ValueError, AttributeError):
            raise ValidationError({"qr_code": "Invalid or unrecognized FitSphere member QR code."})

        member = Member.objects.select_related("user").filter(qr_token=parsed_uuid).first()
        if member is None:
            return Response(
                {"detail": "Member QR pass not found. Please refresh or regenerate your QR code."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not member.is_active or not member.user.is_active:
            raise ValidationError({"detail": f"{member.user.username}'s member account is inactive."})

        now_local = timezone.localtime()
        today = now_local.date()
        now_time = now_local.time().replace(microsecond=0)

        sync_expired_enrollments(member=member)
        frozen_enrollment = get_frozen_enrollment(member, today=today)
        if frozen_enrollment is not None:
            until_label = (
                f"until {frozen_enrollment.frozen_until.isoformat()}"
                if frozen_enrollment.frozen_until
                else "open-ended"
            )
            raise ValidationError(
                {
                    "detail": (
                        f"{member.user.username}'s membership is frozen ({until_label}) and cannot check in."
                    )
                }
            )
        active_enrollment = get_active_enrollment(member)
        plan_name = active_enrollment.plan.name if active_enrollment else None
        plan_tier = active_enrollment.plan.tier if active_enrollment else None

        existing = Attendance.objects.filter(member=member, date=today).first()
        if existing and existing.status == "present" and existing.check_out is None:
            check_in_dt = timezone.make_aware(
                datetime.combine(today, existing.check_in),
                now_local.tzinfo,
            )
            elapsed_seconds = (now_local - check_in_dt).total_seconds()
            if elapsed_seconds < 60 and not bool(request.data.get("force")):
                return Response(
                    {
                        "action": "cooldown",
                        "message": (
                            f"{member.user.username} already checked in at "
                            f"{existing.check_in.strftime('%I:%M %p')}. Scan again when leaving."
                        ),
                        "member_name": member.user.username,
                        "plan_name": plan_name,
                        "plan_tier": plan_tier,
                        "attendance": AttendanceSerializer(existing).data,
                    },
                    status=status.HTTP_200_OK,
                )

            if now_time <= existing.check_in:
                raise ValidationError(
                    {"check_out": "Check-out time must be later than check-in time."}
                )
            existing.check_out = now_time
            existing.save(update_fields=["check_out"])
            return Response(
                {
                    "action": "check_out",
                    "message": (
                        f"Goodbye, {member.user.username}! Checked out at "
                        f"{now_time.strftime('%I:%M %p')}."
                    ),
                    "member_name": member.user.username,
                    "plan_name": plan_name,
                    "plan_tier": plan_tier,
                    "attendance": AttendanceSerializer(existing).data,
                },
                status=status.HTTP_200_OK,
            )

        if existing and existing.status == "present" and existing.check_out is not None:
            raise ValidationError(
                {
                    "detail": (
                        f"{member.user.username} already checked in "
                        f"({existing.check_in.strftime('%I:%M %p')}) and out "
                        f"({existing.check_out.strftime('%I:%M %p')}) today."
                    )
                }
            )

        if active_enrollment is None:
            raise ValidationError(
                {"detail": f"{member.user.username} does not have an active membership to check in."}
            )

        if existing:
            existing.status = "present"
            existing.check_in = now_time
            existing.check_out = None
            existing.save(update_fields=["status", "check_in", "check_out"])
            record = existing
            http_status = status.HTTP_200_OK
        else:
            record = Attendance.objects.create(
                member=member,
                date=today,
                check_in=now_time,
                status="present",
            )
            http_status = status.HTTP_201_CREATED

        return Response(
            {
                "action": "check_in",
                "message": (
                    f"Welcome, {member.user.username}! Checked in at "
                    f"{now_time.strftime('%I:%M %p')}."
                ),
                "member_name": member.user.username,
                "plan_name": plan_name,
                "plan_tier": plan_tier,
                "attendance": AttendanceSerializer(record).data,
            },
            status=http_status,
        )


class DietPlanPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if request.method in {"GET", "HEAD", "OPTIONS"}:
            return True
        return request.user.role in {"admin", "trainer"}


class DietPlanViewSet(viewsets.ModelViewSet):
    serializer_class = DietPlanSerializer
    permission_classes = [DietPlanPermission]

    def get_queryset(self):
        queryset = DietPlan.objects.select_related("member__user").prefetch_related("meals").order_by("-created_at", "-id")
        user = self.request.user
        if user.role == "member":
            return _latest_only_queryset(queryset.filter(member__user=user))
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return queryset.filter(member__assigned_trainer=trainer) if trainer else queryset.none()
        return queryset

    def perform_create(self, serializer):
        if self.request.user.role == "trainer" and not _trainer_owns_member(
            self.request.user, serializer.validated_data["member"]
        ):
            raise PermissionDenied("You can only create diet plans for your assigned members.")
        plan = serializer.save()
        create_notification(
            plan.member.user,
            category="diet",
            title="New Diet Plan Assigned",
            message=f'Your nutrition plan "{plan.name}" is now available in My Diet.',
        )

    def perform_update(self, serializer):
        member = serializer.validated_data.get("member", serializer.instance.member)
        if self.request.user.role == "trainer" and not _trainer_owns_member(self.request.user, member):
            raise PermissionDenied("You can only update diet plans for your assigned members.")
        serializer.save()


class ProgressLogViewSet(viewsets.ModelViewSet):
    serializer_class = ProgressLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = ProgressLog.objects.select_related("member__user").order_by("recorded_at", "id")
        user = self.request.user
        if user.role == "member":
            return queryset.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return queryset.filter(member__assigned_trainer=trainer) if trainer else queryset.none()
        member_id = self.request.query_params.get("member")
        if member_id:
            queryset = queryset.filter(member_id=member_id)
        return queryset

    def perform_create(self, serializer):
        user = self.request.user
        member = serializer.validated_data["member"]
        if user.role == "member":
            profile = _related(user, "member_profile")
            if profile is None or member.id != profile.id:
                raise PermissionDenied("You can only log your own progress.")
        elif user.role == "trainer" and not _trainer_owns_member(user, member):
            raise PermissionDenied("You can only log progress for your assigned members.")

        log = serializer.save(recorded_by=user)
        _sync_member_latest_measurements(log.member)

    def perform_update(self, serializer):
        user = self.request.user
        member = serializer.instance.member
        if user.role == "member" and member.user_id != user.id:
            raise PermissionDenied("You can only edit your own progress logs.")
        if user.role == "trainer" and not _trainer_owns_member(user, member):
            raise PermissionDenied("You can only edit progress logs for your assigned members.")
        log = serializer.save()
        _sync_member_latest_measurements(log.member)

    def perform_destroy(self, instance):
        user = self.request.user
        member = instance.member
        if user.role == "member" and member.user_id != user.id:
            raise PermissionDenied("You can only delete your own progress logs.")
        if user.role == "trainer" and not _trainer_owns_member(user, member):
            raise PermissionDenied("You can only delete progress logs for your assigned members.")
        instance.delete()
        _sync_member_latest_measurements(member)

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        base_qs = self.get_queryset()
        total_entries = base_qs.count()

        days_param = (request.query_params.get("days") or "").strip().lower()
        days_value = "all"
        window_qs = base_qs
        if days_param and days_param != "all":
            try:
                parsed_days = int(days_param)
            except ValueError as exc:
                raise ValidationError({"days": "Use a positive number of days or 'all'."}) from exc
            if parsed_days <= 0 or parsed_days > 3650:
                raise ValidationError({"days": "Days filter must be between 1 and 3650."})
            days_value = parsed_days
            cutoff = timezone.localdate() - timedelta(days=parsed_days - 1)
            window_qs = base_qs.filter(recorded_at__gte=cutoff)

        member_obj = None
        if request.user.role == "member":
            member_obj = _related(request.user, "member_profile")
        elif request.query_params.get("member"):
            member_obj = Member.objects.filter(pk=request.query_params["member"]).first()

        attendance_stats = _attendance_progress_stats(member_obj)

        logs = list(window_qs)
        if not logs:
            return Response({
                "count": 0,
                "total_entries": total_entries,
                "days": days_value,
                "latest": None,
                "starting_weight": None,
                "current_weight": None,
                "weight_change": None,
                "min_weight": None,
                "max_weight": None,
                "avg_weight": None,
                "bmi_change": None,
                "body_fat_change": None,
                "waist_change": None,
                "chest_change": None,
                "arms_change": None,
                "hips_change": None,
                "attendance": attendance_stats,
                "series": [],
            })

        first_log = logs[0]
        latest_log = logs[-1]
        weights = [log.weight for log in logs]
        weight_change = (latest_log.weight - first_log.weight).quantize(Decimal("0.01"))
        avg_weight = (sum(weights) / Decimal(len(weights))).quantize(Decimal("0.01"))
        return Response({
            "count": len(logs),
            "total_entries": total_entries,
            "days": days_value,
            "latest": self.get_serializer(latest_log).data,
            "starting_weight": str(first_log.weight),
            "current_weight": str(latest_log.weight),
            "weight_change": str(weight_change),
            "min_weight": str(min(weights)),
            "max_weight": str(max(weights)),
            "avg_weight": str(avg_weight),
            "bmi_change": _metric_delta(logs, "bmi"),
            "body_fat_change": _metric_delta(logs, "body_fat_pct"),
            "waist_change": _metric_delta(logs, "waist_cm"),
            "chest_change": _metric_delta(logs, "chest_cm"),
            "arms_change": _metric_delta(logs, "arms_cm"),
            "hips_change": _metric_delta(logs, "hips_cm"),
            "attendance": attendance_stats,
            "series": self.get_serializer(logs, many=True).data,
        })


class GenerateDietPlanView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, member_id):
        try:
            member = Member.objects.select_related("user").get(id=member_id, is_active=True)
        except Member.DoesNotExist:
            return Response({"error": "Member not found"}, status=404)

        if request.user.role == "member":
            profile = _related(request.user, "member_profile")
            if profile is None or profile.id != member.id:
                return Response(
                    {"error": "You can only generate a diet plan for your own profile."},
                    status=403,
                )
        elif request.user.role == "trainer":
            if not _trainer_owns_member(request.user, member):
                return Response(
                    {"error": "You can only generate diet plans for your assigned members."},
                    status=403,
                )
        elif request.user.role != "admin":
            return Response({"error": "You cannot generate diet plans."}, status=403)

        mode = (request.data.get("mode") or "auto").strip().lower()
        use_ai = False if mode == "rule_based" else None

        try:
            diet_plan, source = recommend_diet_with_ai(member, use_ai=use_ai)
        except ValueError as error:
            return Response({"error": str(error)}, status=400)

        create_notification(
            member.user,
            category="diet",
            title="New Diet Plan Generated",
            message=f'Your nutrition plan "{diet_plan.name}" has been created.',
        )

        return Response({
            "message": "Diet plan generated successfully",
            "diet_plan_id": diet_plan.id,
            "member": member.user.username,
            "plan_name": diet_plan.name,
            "goal": diet_plan.goal,
            "source": source,
            "plan": DietPlanSerializer(diet_plan).data,
        })


class GenerateWorkoutPlanView(APIView):
    permission_classes = [IsAdminOrTrainer]

    def post(self, request, member_id):
        try:
            member = Member.objects.select_related("user").get(id=member_id, is_active=True)
        except Member.DoesNotExist:
            return Response({"error": "Member not found"}, status=404)

        trainer = None
        if request.user.role == "trainer":
            trainer = _related(request.user, "trainer_profile")
            if trainer is None:
                return Response({"error": "Trainer profile not found"}, status=400)
            if member.assigned_trainer_id != trainer.id:
                return Response(
                    {"error": "You can only generate workout plans for your assigned members."},
                    status=403,
                )

        mode = (request.data.get("mode") or "auto").strip().lower()
        use_ai = False if mode == "rule_based" else None

        try:
            workout_plan, source = recommend_workout_with_ai(member, trainer=trainer, use_ai=use_ai)
        except ValueError as error:
            return Response({"error": str(error)}, status=400)

        create_notification(
            member.user,
            category="workout",
            title="New Workout Plan Generated",
            message=f'Your personalized workout split "{workout_plan.title}" is ready.',
        )

        return Response({
            "message": "Workout plan generated successfully",
            "workout_plan_id": workout_plan.id,
            "member": member.user.username,
            "plan_name": workout_plan.title,
            "exercise_count": workout_plan.exercises.count(),
            "source": source,
            "plan": WorkoutPlanSerializer(workout_plan).data,
        })


class AnnouncementViewSet(viewsets.ModelViewSet):
    serializer_class = AnnouncementSerializer

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get_queryset(self):
        user = self.request.user
        qs = Announcement.objects.select_related("created_by").all()
        if user.role == "admin":
            return qs
        if user.role == "member":
            return qs.filter(audience__in=["all", "members"])
        if user.role == "trainer":
            return qs.filter(audience__in=["all", "trainers"])
        return qs.filter(audience="all")

    def perform_create(self, serializer):
        announcement = serializer.save(created_by=self.request.user)
        broadcast_announcement(announcement)

    @action(detail=False, methods=["post"], url_path="run-expiry-reminders", permission_classes=[IsAdmin])
    def run_expiry_reminders(self, request):
        result = generate_expiry_reminders()
        return Response(result)


class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "delete", "head", "options"]

    def _sync_member_reminders(self):
        user = self.request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            if member is not None:
                generate_expiry_reminders(member=member)

    def get_queryset(self):
        self._sync_member_reminders()
        qs = Notification.objects.filter(recipient=self.request.user)
        if self.request.query_params.get("unread") == "true":
            qs = qs.filter(is_read=False)
        return qs

    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        self._sync_member_reminders()
        count = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({"unread_count": count})

    @action(detail=True, methods=["post"], url_path="mark-read")
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])
        return Response(self.get_serializer(notification).data)

    @action(detail=False, methods=["post"], url_path="mark-all-read")
    def mark_all_read(self, request):
        updated = Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({"marked_read": updated})


class GymSessionViewSet(viewsets.ModelViewSet):
    serializer_class = GymSessionSerializer

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS") or getattr(self, "action", None) in (
            "book",
            "cancel_booking",
            "join_waitlist",
            "leave_waitlist",
        ):
            return [IsAuthenticated()]
        return [IsAdminOrTrainer()]

    def get_queryset(self):
        qs = GymSession.objects.select_related("trainer__user").prefetch_related("bookings")
        upcoming = self.request.query_params.get("upcoming")
        if upcoming == "true":
            today = timezone.localdate()
            qs = qs.filter(date__gte=today, status="scheduled")
        session_type = self.request.query_params.get("session_type")
        if session_type:
            qs = qs.filter(session_type=session_type)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                raise PermissionDenied("This account has no trainer profile yet.")
            serializer.save(trainer=trainer)
            return
        serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        instance = serializer.instance
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or instance.trainer_id != trainer.id:
                raise PermissionDenied("You can only modify your own sessions.")
        prev_status = instance.status
        updated = serializer.save()
        if prev_status != "cancelled" and updated.status == "cancelled":
            active_bookings = list(
                updated.bookings.select_related("member__user").filter(status="booked")
            )
            if active_bookings:
                updated.bookings.filter(status="booked").update(status="cancelled")
                for b in active_bookings:
                    create_notification(
                        b.member.user,
                        category="booking",
                        title="Session Cancelled",
                        message=f'"{updated.title}" on {updated.date} was cancelled.',
                    )

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or instance.trainer_id != trainer.id:
                raise PermissionDenied("You can only delete your own sessions.")
        instance.delete()

    @action(detail=True, methods=["post"], url_path="book")
    def book(self, request, pk=None):
        user = request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            if member is None or not member.is_active:
                raise PermissionDenied("Your member profile is not active.")
        elif user.role == "admin":
            member_id = request.data.get("member_id") or request.data.get("member")
            if not member_id:
                raise ValidationError({"member_id": "Specify member_id to book on their behalf."})
            member = Member.objects.filter(id=member_id, is_active=True).first()
            if member is None:
                raise ValidationError({"member_id": "Active member not found."})
        else:
            raise PermissionDenied("Only members or admins can create session bookings.")

        if get_active_enrollment(member) is None:
            raise ValidationError(
                {"detail": "An active gym membership is required to book classes or PT slots."}
            )

        notes = str(request.data.get("notes") or "").strip()
        with transaction.atomic():
            session = GymSession.objects.select_for_update().get(pk=pk)
            if session.status != "scheduled":
                raise ValidationError({"detail": "This session is not open for booking."})
            now_local = timezone.localtime()
            if session.date < now_local.date() or (
                session.date == now_local.date() and session.end_time <= now_local.time()
            ):
                raise ValidationError({"detail": "Cannot book a session that has already ended."})

            existing = SessionBooking.objects.filter(session=session, member=member).first()
            if existing and existing.status in ("booked", "attended"):
                raise ValidationError({"detail": "You already have an active booking for this session."})

            taken = SessionBooking.objects.filter(
                session=session, status__in=["booked", "attended"]
            ).count()
            if taken >= session.capacity:
                raise ValidationError({"detail": "Sorry, this session is already full."})

            if existing:
                existing.status = "booked"
                existing.notes = notes
                existing.save(update_fields=["status", "notes", "updated_at"])
                booking = existing
                code = status.HTTP_200_OK
            else:
                booking = SessionBooking.objects.create(
                    session=session,
                    member=member,
                    status="booked",
                    notes=notes,
                )
                code = status.HTTP_201_CREATED

        if session.trainer is not None:
            create_notification(
                session.trainer.user,
                category="booking",
                title="New Session Booking",
                message=f'{member.user.username} booked "{session.title}" on {session.date}.',
            )
        create_notification(
            member.user,
            category="booking",
            title="Session Confirmed",
            message=f'You are booked for "{session.title}" on {session.date} at {session.start_time.strftime("%I:%M %p")}.',
        )
        return Response(SessionBookingSerializer(booking).data, status=code)

    @action(detail=True, methods=["post"], url_path="cancel-booking")
    def cancel_booking(self, request, pk=None):
        session = self.get_object()
        if request.user.role != "member":
            raise PermissionDenied("Members can cancel their booking from here.")
        member = _related(request.user, "member_profile")
        booking = SessionBooking.objects.filter(session=session, member=member, status="booked").first()
        if booking is None:
            raise ValidationError({"detail": "No active booking found for this session."})
        booking.status = "cancelled"
        booking.save(update_fields=["status", "updated_at"])
        if session.trainer is not None:
            create_notification(
                session.trainer.user,
                category="booking",
                title="Booking Cancelled",
                message=f'{member.user.username} cancelled "{session.title}" on {session.date}.',
            )
        promote_next_waitlisted(session)
        return Response(SessionBookingSerializer(booking).data)

    @action(detail=True, methods=["post"], url_path="join-waitlist")
    def join_waitlist(self, request, pk=None):
        if request.user.role != "member":
            raise PermissionDenied("Members can join session waitlists.")
        member = _related(request.user, "member_profile")
        if member is None or not member.is_active:
            raise PermissionDenied("Your member profile is not active.")
        if get_active_enrollment(member) is None:
            raise ValidationError({"detail": "An active gym membership is required."})

        with transaction.atomic():
            session = GymSession.objects.select_for_update().get(pk=pk)
            if session.status != "scheduled":
                raise ValidationError({"detail": "This session is not open."})
            existing = SessionBooking.objects.filter(session=session, member=member).first()
            if existing and existing.status in ("booked", "attended"):
                raise ValidationError({"detail": "You are already booked for this session."})
            if existing and existing.status == "waitlisted":
                return Response(SessionBookingSerializer(existing).data)

            if session.seats_left > 0:
                if existing:
                    existing.status = "booked"
                    existing.save(update_fields=["status", "updated_at"])
                    booking = existing
                else:
                    booking = SessionBooking.objects.create(
                        session=session, member=member, status="booked"
                    )
                return Response(SessionBookingSerializer(booking).data, status=status.HTTP_201_CREATED)

            if existing:
                existing.status = "waitlisted"
                existing.save(update_fields=["status", "updated_at"])
                booking = existing
            else:
                booking = SessionBooking.objects.create(
                    session=session, member=member, status="waitlisted"
                )
        return Response(SessionBookingSerializer(booking).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="leave-waitlist")
    def leave_waitlist(self, request, pk=None):
        session = self.get_object()
        if request.user.role != "member":
            raise PermissionDenied("Members can leave session waitlists.")
        member = _related(request.user, "member_profile")
        booking = SessionBooking.objects.filter(
            session=session, member=member, status="waitlisted"
        ).first()
        if booking is None:
            raise ValidationError({"detail": "You are not on the waitlist for this session."})
        booking.status = "cancelled"
        booking.save(update_fields=["status", "updated_at"])
        return Response(SessionBookingSerializer(booking).data)


class SessionBookingViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SessionBookingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = SessionBooking.objects.select_related("session__trainer__user", "member__user")
        user = self.request.user
        if user.role == "member":
            return qs.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return qs.filter(session__trainer=trainer) if trainer else qs.none()
        return qs

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        booking = self.get_object()
        user = request.user
        if user.role == "member" and booking.member.user_id != user.id:
            raise PermissionDenied("You can only cancel your own booking.")
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or booking.session.trainer_id != trainer.id:
                raise PermissionDenied("You can only manage bookings for your sessions.")
        if booking.status != "booked":
            raise ValidationError({"detail": f"Cannot cancel a booking with status '{booking.status}'."})
        booking.status = "cancelled"
        booking.save(update_fields=["status", "updated_at"])
        if booking.session.trainer is not None and user.role == "member":
            create_notification(
                booking.session.trainer.user,
                category="booking",
                title="Booking Cancelled",
                message=f'{booking.member.user.username} cancelled "{booking.session.title}".',
            )
        promote_next_waitlisted(booking.session)
        return Response(self.get_serializer(booking).data)

    @action(detail=True, methods=["post"], url_path="mark-status", permission_classes=[IsAdminOrTrainer])
    def mark_status(self, request, pk=None):
        booking = self.get_object()
        user = request.user
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None or booking.session.trainer_id != trainer.id:
                raise PermissionDenied("You can only mark bookings for your own sessions.")
        next_status = str(request.data.get("status") or "").strip().lower()
        if next_status not in ("booked", "attended", "cancelled", "no_show"):
            raise ValidationError({"status": "Choose one of booked, attended, cancelled, or no_show."})
        booking.status = next_status
        booking.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(booking).data)


class CoachMessageViewSet(viewsets.ModelViewSet):
    serializer_class = CoachMessageSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        qs = CoachMessage.objects.select_related("member__user", "trainer__user", "sender")
        user = self.request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            return qs.filter(member=member) if member else qs.none()
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                return qs.none()
            qs = qs.filter(trainer=trainer)
            member_id = self.request.query_params.get("member")
            if member_id:
                qs = qs.filter(member_id=member_id)
            return qs
        member_id = self.request.query_params.get("member")
        if member_id:
            qs = qs.filter(member_id=member_id)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            if member is None or not member.is_active:
                raise PermissionDenied("Your member profile is not active.")
            if member.assigned_trainer is None:
                raise ValidationError(
                    {"detail": "No trainer is assigned yet. Ask admin to assign a coach."}
                )
            msg = serializer.save(member=member, trainer=member.assigned_trainer, sender=user)
            create_notification(
                member.assigned_trainer.user,
                category="chat",
                title=f"Message from {member.user.username}",
                message=msg.body[:120],
            )
            return

        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                raise PermissionDenied("This account has no trainer profile.")
            member_id = self.request.data.get("member")
            if not member_id:
                raise ValidationError({"member": "Select an assigned member to message."})
            member = Member.objects.select_related("user").filter(id=member_id, is_active=True).first()
            if member is None or member.assigned_trainer_id != trainer.id:
                raise PermissionDenied("You can only message your assigned members.")
            msg = serializer.save(member=member, trainer=trainer, sender=user)
            create_notification(
                member.user,
                category="chat",
                title=f"Message from Coach {trainer.user.username}",
                message=msg.body[:120],
            )
            return

        raise PermissionDenied("Only members and assigned trainers can exchange coaching messages.")

    @action(detail=False, methods=["get"], url_path="threads")
    def threads(self, request):
        user = request.user
        rows = []
        if user.role == "member":
            member = _related(user, "member_profile")
            if member and member.assigned_trainer:
                trainer = member.assigned_trainer
                last = CoachMessage.objects.filter(member=member, trainer=trainer).order_by("-created_at", "-id").first()
                unread = CoachMessage.objects.filter(member=member, trainer=trainer, is_read=False).exclude(sender=user).count()
                rows.append({
                    "member_id": member.id,
                    "member_name": user.username,
                    "trainer_id": trainer.id,
                    "trainer_name": trainer.user.username,
                    "trainer_specialization": trainer.specialization,
                    "last_message": last.body if last else None,
                    "last_message_at": last.created_at if last else None,
                    "unread_count": unread,
                })
            return Response(rows)

        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            if trainer is None:
                return Response([])
            members = Member.objects.select_related("user").filter(assigned_trainer=trainer, is_active=True)
            for m in members:
                last = CoachMessage.objects.filter(member=m, trainer=trainer).order_by("-created_at", "-id").first()
                unread = CoachMessage.objects.filter(member=m, trainer=trainer, is_read=False).exclude(sender=user).count()
                rows.append({
                    "member_id": m.id,
                    "member_name": m.user.username,
                    "goal": m.goal,
                    "trainer_id": trainer.id,
                    "trainer_name": user.username,
                    "last_message": last.body if last else None,
                    "last_message_at": last.created_at if last else None,
                    "unread_count": unread,
                })
            rows.sort(key=lambda r: r["last_message_at"].isoformat() if r["last_message_at"] else "", reverse=True)
            return Response(rows)

        members = Member.objects.select_related("user", "assigned_trainer__user").filter(
            is_active=True, assigned_trainer__isnull=False
        )
        for m in members:
            last = CoachMessage.objects.filter(member=m).order_by("-created_at", "-id").first()
            rows.append({
                "member_id": m.id,
                "member_name": m.user.username,
                "trainer_id": m.assigned_trainer_id,
                "trainer_name": m.assigned_trainer.user.username,
                "last_message": last.body if last else None,
                "last_message_at": last.created_at if last else None,
                "unread_count": 0,
            })
        return Response(rows)

    @action(detail=False, methods=["post"], url_path="mark-thread-read")
    def mark_thread_read(self, request):
        user = request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            if member is None:
                return Response({"marked_read": 0})
            updated = CoachMessage.objects.filter(member=member, is_read=False).exclude(sender=user).update(is_read=True)
            return Response({"marked_read": updated})
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            member_id = request.data.get("member") or request.data.get("member_id")
            if trainer is None or not member_id:
                return Response({"marked_read": 0})
            updated = CoachMessage.objects.filter(
                trainer=trainer, member_id=member_id, is_read=False
            ).exclude(sender=user).update(is_read=True)
            return Response({"marked_read": updated})
        return Response({"marked_read": 0})


class WorkoutTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = WorkoutTemplateSerializer
    permission_classes = [IsAdminOrTrainer]
    queryset = WorkoutTemplate.objects.select_related("created_by").all()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"], url_path="apply")
    def apply_template(self, request, pk=None):
        template = self.get_object()
        member_id = request.data.get("member") or request.data.get("member_id")
        if not member_id:
            raise ValidationError({"member": "Select a member to apply this workout template."})
        member = Member.objects.select_related("user").filter(id=member_id, is_active=True).first()
        if member is None:
            raise ValidationError({"member": "Active member not found."})

        trainer = None
        if request.user.role == "trainer":
            trainer = _related(request.user, "trainer_profile")
            if trainer is None or member.assigned_trainer_id != trainer.id:
                raise PermissionDenied("You can only apply workout templates to your assigned members.")

        with transaction.atomic():
            plan = WorkoutPlan.objects.create(
                member=member,
                trainer=trainer,
                title=template.title,
                description=template.description or f"Applied from template: {template.title}",
            )
            items = [
                Exercise(
                    workout=plan,
                    name=str(ex.get("name") or "Exercise").strip(),
                    sets=max(1, int(ex.get("sets") or 3)),
                    reps=max(1, int(ex.get("reps") or 10)),
                    rest_seconds=max(0, int(ex.get("rest_seconds") or 60)),
                    notes=str(ex.get("notes") or "").strip(),
                )
                for ex in (template.exercises or [])
                if str(ex.get("name") or "").strip()
            ]
            if items:
                Exercise.objects.bulk_create(items)

        create_notification(
            member.user,
            category="workout",
            title="New Workout Plan Assigned",
            message=f'Your coach applied workout template "{plan.title}".',
        )
        return Response(WorkoutPlanSerializer(plan).data, status=status.HTTP_201_CREATED)


class DietTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = DietTemplateSerializer
    permission_classes = [IsAdminOrTrainer]
    queryset = DietTemplate.objects.select_related("created_by").all()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"], url_path="apply")
    def apply_template(self, request, pk=None):
        template = self.get_object()
        member_id = request.data.get("member") or request.data.get("member_id")
        if not member_id:
            raise ValidationError({"member": "Select a member to apply this diet template."})
        member = Member.objects.select_related("user").filter(id=member_id, is_active=True).first()
        if member is None:
            raise ValidationError({"member": "Active member not found."})

        if request.user.role == "trainer" and not _trainer_owns_member(request.user, member):
            raise PermissionDenied("You can only apply diet templates to your assigned members.")

        with transaction.atomic():
            plan = DietPlan.objects.create(
                member=member,
                name=template.name,
                goal=template.goal,
                calories_target=template.calories_target,
                description=template.description or f"Applied from template: {template.name}",
            )
            meals = [
                DietMeal(
                    diet_plan=plan,
                    meal_type=str(m.get("meal_type") or "lunch"),
                    food=str(m.get("food") or "Meal").strip(),
                    quantity=str(m.get("quantity") or "1 serving"),
                    notes=str(m.get("notes") or "").strip(),
                )
                for m in (template.meals or [])
                if str(m.get("food") or "").strip()
            ]
            if meals:
                DietMeal.objects.bulk_create(meals)

        create_notification(
            member.user,
            category="diet",
            title="New Diet Plan Assigned",
            message=f'Your nutrition template "{plan.name}" is now available.',
        )
        return Response(DietPlanSerializer(plan).data, status=status.HTTP_201_CREATED)


def _parse_month_window(raw_month):
    """Parse optional YYYY-MM filter into (key, start_date, end_date)."""
    value = (raw_month or "").strip().lower()
    if not value or value == "all":
        return None, None, None
    try:
        start_dt = datetime.strptime(value, "%Y-%m").date().replace(day=1)
    except ValueError as exc:
        raise ValidationError({"month": "Use YYYY-MM format (e.g. 2026-12)."}) from exc
    end_dt = start_dt + relativedelta(months=1) - timedelta(days=1)
    return start_dt.strftime("%Y-%m"), start_dt, end_dt


def _csv_cell(val):
    """Neutralize spreadsheet formula prefixes in exported CSV cells."""
    if val is None:
        return ""
    text = str(val)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def _build_monthly_breakdown(today, selected_month=None):
    """Aggregate monthly revenue, enrollments, attendance & joins via SQL TruncMonth."""
    buckets = {}

    def ensure_bucket(dt_val):
        if dt_val is None:
            return None
        d = dt_val.date() if hasattr(dt_val, "date") else dt_val
        key = d.strftime("%Y-%m")
        if key not in buckets:
            buckets[key] = {
                "month": key,
                "month_label": d.strftime("%b %Y"),
                "collected": Decimal("0.00"),
                "pending": Decimal("0.00"),
                "paid_transactions": 0,
                "enrollments": 0,
                "attendance_present": 0,
                "attendance_absent": 0,
                "new_members": 0,
            }
        return buckets[key]

    ensure_bucket(today.replace(day=1))
    if selected_month:
        ensure_bucket(datetime.strptime(selected_month, "%Y-%m").date())

    for row in (
        Payment.objects.annotate(m=TruncMonth("payment_date"))
        .values("m")
        .annotate(
            collected=Sum("amount", filter=Q(status="paid")),
            pending=Sum("amount", filter=Q(status="pending")),
            paid_transactions=Count("id", filter=Q(status="paid")),
        )
    ):
        b = ensure_bucket(row["m"])
        if b:
            b["collected"] += row["collected"] or Decimal("0.00")
            b["pending"] += row["pending"] or Decimal("0.00")
            b["paid_transactions"] += row["paid_transactions"] or 0

    for row in (
        MembershipEnrollment.objects.annotate(m=TruncMonth("start_date"))
        .values("m")
        .annotate(enrollments=Count("id"))
    ):
        b = ensure_bucket(row["m"])
        if b:
            b["enrollments"] += row["enrollments"] or 0

    for row in (
        Attendance.objects.annotate(m=TruncMonth("date"))
        .values("m")
        .annotate(
            present=Count("id", filter=Q(status="present")),
            absent=Count("id", filter=Q(status="absent")),
        )
    ):
        b = ensure_bucket(row["m"])
        if b:
            b["attendance_present"] += row["present"] or 0
            b["attendance_absent"] += row["absent"] or 0

    for row in (
        Member.objects.annotate(m=TruncMonth("join_date"))
        .values("m")
        .annotate(joins=Count("id"))
    ):
        b = ensure_bucket(row["m"])
        if b:
            b["new_members"] += row["joins"] or 0

    ordered_keys = sorted(buckets.keys(), reverse=True)
    formatted = []
    for k in ordered_keys:
        if selected_month and k != selected_month:
            continue
        item = buckets[k]
        formatted.append({
            "month": item["month"],
            "month_label": item["month_label"],
            "collected": str(item["collected"].quantize(Decimal("0.01"))),
            "pending": str(item["pending"].quantize(Decimal("0.01"))),
            "paid_transactions": item["paid_transactions"],
            "enrollments": item["enrollments"],
            "attendance_present": item["attendance_present"],
            "attendance_absent": item["attendance_absent"],
            "new_members": item["new_members"],
        })
    return formatted, ordered_keys


class AdminReportsSummaryView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        today = timezone.localdate()
        sync_expired_enrollments(today=today)

        month_key, start_dt, end_dt = _parse_month_window(request.query_params.get("month"))

        payments_qs = Payment.objects.all()
        enrollments_qs = MembershipEnrollment.objects.select_related("plan")
        attendance_qs = Attendance.objects.all()
        if start_dt and end_dt:
            payments_qs = payments_qs.filter(payment_date__range=(start_dt, end_dt))
            enrollments_qs = enrollments_qs.filter(start_date__range=(start_dt, end_dt))
            attendance_qs = attendance_qs.filter(date__range=(start_dt, end_dt))

        paid_qs = payments_qs.filter(status="paid")
        pending_qs = payments_qs.filter(status="pending")
        total_collected = paid_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        total_pending = pending_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

        by_method = [
            {
                "payment_method": row["payment_method"],
                "count": row["count"],
                "total": str((row["total"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            }
            for row in paid_qs.values("payment_method")
            .annotate(count=Count("id"), total=Sum("amount"))
            .order_by("-total")
        ]

        status_counts = {"active": 0, "pending_payment": 0, "expired": 0, "cancelled": 0}
        for row in enrollments_qs.values("status").annotate(cnt=Count("id")):
            status_counts[row["status"]] = row["cnt"]

        expiring_soon = MembershipEnrollment.objects.filter(
            status="active",
            end_date__gte=today,
            end_date__lte=today + timedelta(days=7),
        ).count()

        plan_paid_map = {}
        for row in (
            paid_qs.values("enrollment__plan_id")
            .annotate(total=Sum("amount"))
        ):
            plan_paid_map[row["enrollment__plan_id"]] = row["total"] or Decimal("0.00")

        plan_breakdown = []
        for row in (
            enrollments_qs.values("plan_id", "plan__name", "plan__tier")
            .annotate(enrollments=Count("id"))
            .order_by("-enrollments", "plan__name")
        ):
            rev = plan_paid_map.get(row["plan_id"], Decimal("0.00"))
            plan_breakdown.append({
                "plan": row["plan__name"],
                "tier": row["plan__tier"],
                "enrollments": row["enrollments"],
                "revenue": str(Decimal(rev).quantize(Decimal("0.01"))),
            })

        if start_dt and end_dt:
            attendance_period_present = attendance_qs.filter(status="present").count()
        else:
            attendance_period_present = attendance_qs.filter(
                date__gte=today - timedelta(days=30), status="present"
            ).count()

        monthly_breakdown, available_months = _build_monthly_breakdown(today, selected_month=month_key)

        return Response({
            "generated_on": str(today),
            "selected_month": month_key or "all",
            "available_months": available_months,
            "monthly_breakdown": monthly_breakdown,
            "revenue": {
                "total_collected": str(Decimal(total_collected).quantize(Decimal("0.01"))),
                "total_pending": str(Decimal(total_pending).quantize(Decimal("0.01"))),
                "paid_count": paid_qs.count(),
                "by_method": by_method,
            },
            "memberships": {
                **status_counts,
                "expiring_in_7_days": expiring_soon,
                "plan_breakdown": plan_breakdown,
            },
            "operations": {
                "active_members": Member.objects.filter(is_active=True).count(),
                "active_trainers": Trainer.objects.count(),
                "attendance_present_30d": attendance_period_present,
                "upcoming_sessions": GymSession.objects.filter(date__gte=today, status="scheduled").count(),
                "total_bookings": SessionBooking.objects.filter(status__in=["booked", "attended"]).count(),
            },
        })


class _ReportPdfRenderer(BaseRenderer):
    media_type = "application/pdf"
    format = "pdf"
    charset = None

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class _ReportCsvRenderer(BaseRenderer):
    media_type = "text/csv"
    format = "csv"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class AdminReportsExportView(APIView):
    permission_classes = [IsAdmin]
    renderer_classes = [JSONRenderer, _ReportCsvRenderer, _ReportPdfRenderer]

    def _collect_report(self, report_type, month_key, start_dt, end_dt):
        if report_type == "monthly":
            monthly_rows, _ = _build_monthly_breakdown(timezone.localdate(), selected_month=month_key)
            headers = [
                "Month", "Month Label", "Collected Revenue (INR)", "Pending Dues (INR)",
                "Paid Transactions", "New Enrollments", "Present Check-Ins",
                "Absent Logs", "New Members",
            ]
            rows = [
                [
                    row["month"], row["month_label"], row["collected"], row["pending"],
                    row["paid_transactions"], row["enrollments"], row["attendance_present"],
                    row["attendance_absent"], row["new_members"],
                ]
                for row in monthly_rows
            ]
            return "monthly", "FitSphere Monthly Summary Report", headers, rows

        if report_type == "enrollments":
            qs = MembershipEnrollment.objects.select_related("member__user", "plan")
            if start_dt and end_dt:
                qs = qs.filter(start_date__range=(start_dt, end_dt))
            headers = [
                "ID", "Member", "Plan", "Tier", "Start Date", "End Date",
                "Status", "Subtotal", "Discount", "GST", "Total", "Paid", "Due",
            ]
            rows = []
            for (
                eid, username, plan_name, tier, s_date, e_date,
                e_status, plan_price, discount, gst_rate, paid_sum,
            ) in qs.annotate(
                paid_sum=Sum("payments__amount", filter=Q(payments__status="paid"))
            ).order_by("-start_date", "-id").values_list(
                "id", "member__user__username", "plan__name", "plan__tier",
                "start_date", "end_date", "status", "plan__price",
                "discount_amount", "gst_rate", "paid_sum",
            ).iterator(chunk_size=500):
                subtotal = Decimal(plan_price or 0).quantize(Decimal("0.01"))
                disc = Decimal(discount or 0).quantize(Decimal("0.01"))
                taxable = max(Decimal("0.00"), subtotal - disc)
                gst = (taxable * Decimal(gst_rate or 0) / Decimal("100.00")).quantize(Decimal("0.01"))
                total = (taxable + gst).quantize(Decimal("0.01"))
                paid = Decimal(paid_sum or 0).quantize(Decimal("0.01"))
                due = max(Decimal("0.00"), total - paid).quantize(Decimal("0.01"))
                rows.append([
                    _csv_cell(eid), _csv_cell(username), _csv_cell(plan_name),
                    _csv_cell(tier), _csv_cell(s_date), _csv_cell(e_date),
                    _csv_cell(e_status), subtotal, disc, gst, total, paid, due,
                ])
            return "enrollments", "FitSphere Enrollments Report", headers, rows

        if report_type == "attendance":
            qs = Attendance.objects.select_related("member__user")
            if start_dt and end_dt:
                qs = qs.filter(date__range=(start_dt, end_dt))
            headers = ["ID", "Member", "Date", "Check In", "Check Out", "Status"]
            rows = [
                [_csv_cell(v) for v in row]
                for row in qs.order_by("-date", "-id").values_list(
                    "id", "member__user__username", "date", "check_in", "check_out", "status"
                ).iterator(chunk_size=500)
            ]
            return "attendance", "FitSphere Attendance Report", headers, rows

        if report_type == "expenses":
            qs = Expense.objects.select_related("recorded_by")
            if start_dt and end_dt:
                qs = qs.filter(expense_date__range=(start_dt, end_dt))
            headers = ["ID", "Title", "Category", "Amount (INR)", "Expense Date", "Recorded By", "Notes"]
            rows = [
                [_csv_cell(v) for v in row]
                for row in qs.order_by("-expense_date", "-id").values_list(
                    "id", "title", "category", "amount", "expense_date", "recorded_by__username", "notes"
                ).iterator(chunk_size=500)
            ]
            return "expenses", "FitSphere Gym Expenses Report", headers, rows

        qs = Payment.objects.select_related("enrollment__member__user", "enrollment__plan")
        if start_dt and end_dt:
            qs = qs.filter(payment_date__range=(start_dt, end_dt))
        headers = [
            "Receipt", "Transaction ID", "Member", "Plan", "Amount",
            "Method", "Status", "Payment Date", "Gateway Order",
        ]
        rows = [
            [_csv_cell(v) for v in row]
            for row in qs.order_by("-payment_date", "-created_at").values_list(
                "receipt_number", "transaction_id", "enrollment__member__user__username",
                "enrollment__plan__name", "amount", "payment_method", "status",
                "payment_date", "gateway_order_id",
            ).iterator(chunk_size=500)
        ]
        return "payments", "FitSphere Payments Report", headers, rows

    def get(self, request):
        report_type = (request.query_params.get("type") or "payments").strip().lower()
        export_format = (
            request.query_params.get("export_format")
            or request.query_params.get("format")
            or "csv"
        ).strip().lower()
        month_key, start_dt, end_dt = _parse_month_window(request.query_params.get("month"))
        file_suffix = month_key or "all"

        normalized_type, title, headers, rows = self._collect_report(
            report_type, month_key, start_dt, end_dt
        )

        if export_format == "pdf":
            period_label = month_key or "All Time"
            subtitle = f"Period: {period_label} | Generated: {timezone.localdate()} | Rows: {len(rows)}"
            pdf_bytes = build_report_pdf(title, subtitle, headers, rows)
            response = HttpResponse(pdf_bytes, content_type="application/pdf")
            response["Content-Disposition"] = (
                f'attachment; filename="fitsphere_{normalized_type}_{file_suffix}.pdf"'
            )
            return response

        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(headers)
        for row in rows:
            writer.writerow(row)

        response = HttpResponse(buffer.getvalue(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = (
            f'attachment; filename="fitsphere_{normalized_type}_{file_suffix}.csv"'
        )
        return response


class CoachAdjustmentViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = CoachAdjustmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = CoachAdjustment.objects.select_related(
            "member__user", "trainer__user", "reviewed_by"
        ).order_by("-created_at", "-id")
        user = self.request.user
        if user.role == "member":
            return qs.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return qs.filter(member__assigned_trainer=trainer) if trainer else qs.none()
        return qs

    @action(detail=False, methods=["post"], url_path="run-weekly-review", permission_classes=[IsAdminOrTrainer])
    def run_weekly_review(self, request):
        user = request.user
        member_id = request.data.get("member_id")
        anchor_raw = request.data.get("anchor_date")
        anchor_date = None
        if anchor_raw:
            try:
                anchor_date = date.fromisoformat(str(anchor_raw))
            except ValueError as exc:
                raise ValidationError({"anchor_date": "Use YYYY-MM-DD."}) from exc

        qs = Member.objects.filter(is_active=True).select_related("user", "assigned_trainer")
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            qs = qs.filter(assigned_trainer=trainer) if trainer else qs.none()
        if member_id:
            qs = qs.filter(pk=member_id)

        summaries, proposals = run_weekly_coach_sweep(queryset=qs, anchor_date=anchor_date)
        return Response({
            "summaries_created_or_updated": len(summaries),
            "proposals_pending": sum(1 for p in proposals if p.status == "pending"),
            "proposals": CoachAdjustmentSerializer(proposals, many=True).data,
            "summaries": WeeklyCoachSummarySerializer(summaries, many=True).data,
        })

    def _review_action(self, request, approve):
        adj = self.get_object()
        if request.user.role not in {"admin", "trainer"}:
            raise PermissionDenied("Only trainers or admins can review adjustments.")
        if request.user.role == "trainer" and not _trainer_owns_member(request.user, adj.member):
            raise PermissionDenied("You can only review adjustments for your assigned members.")
        proposed_calories = request.data.get("proposed_calories")
        trainer_notes = (request.data.get("trainer_notes") or "").strip()
        updated = apply_coach_adjustment(
            adj,
            request.user,
            approve=approve,
            trainer_notes=trainer_notes,
            proposed_calories=proposed_calories,
        )
        return Response(CoachAdjustmentSerializer(updated).data)

    @action(detail=True, methods=["post"], url_path="approve", permission_classes=[IsAdminOrTrainer])
    def approve(self, request, pk=None):
        return self._review_action(request, approve=True)

    @action(detail=True, methods=["post"], url_path="reject", permission_classes=[IsAdminOrTrainer])
    def reject(self, request, pk=None):
        return self._review_action(request, approve=False)


class WeeklyCoachSummaryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = WeeklyCoachSummarySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = WeeklyCoachSummary.objects.select_related("member__user").order_by("-week_start", "-id")
        user = self.request.user
        if user.role == "member":
            return qs.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return qs.filter(member__assigned_trainer=trainer) if trainer else qs.none()
        return qs


class FoodItemViewSet(viewsets.ModelViewSet):
    serializer_class = FoodItemSerializer
    filter_backends = [filters.SearchFilter, DjangoFilterBackend]
    search_fields = ["name", "serving_description"]
    filterset_fields = ["category", "is_vegetarian"]

    def get_permissions(self):
        return [IsAuthenticated()]

    def get_queryset(self):
        return FoodItem.objects.all().order_by("name", "id")

    def perform_create(self, serializer):
        serializer.save(is_custom=True)


class MealLogViewSet(viewsets.ModelViewSet):
    serializer_class = MealLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = MealLog.objects.select_related(
            "member__user", "diet_plan", "food_item"
        ).order_by("-logged_date", "-id")
        user = self.request.user
        if user.role == "member":
            qs = qs.filter(member__user=user)
        elif user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            qs = qs.filter(member__assigned_trainer=trainer) if trainer else qs.none()
        else:
            member_id = self.request.query_params.get("member")
            if member_id:
                qs = qs.filter(member_id=member_id)
        date_param = self.request.query_params.get("date")
        if date_param:
            qs = qs.filter(logged_date=date_param)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        member = serializer.validated_data.get("member")
        if user.role == "member":
            profile = _related(user, "member_profile")
            if profile is None or (member is not None and member.id != profile.id):
                raise PermissionDenied("You can only log meals for your own profile.")
            member = profile
        elif member is None:
            raise ValidationError({"member": "Member is required."})
        elif user.role == "trainer" and not _trainer_owns_member(user, member):
            raise PermissionDenied("You can only log meals for assigned members.")

        diet_plan = serializer.validated_data.get("diet_plan")
        if diet_plan is None:
            diet_plan = DietPlan.objects.filter(member=member).order_by("-created_at", "-id").first()
        serializer.save(member=member, diet_plan=diet_plan)

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role == "member" and instance.member.user_id != user.id:
            raise PermissionDenied("You can only delete your own meal logs.")
        if user.role == "trainer" and not _trainer_owns_member(user, instance.member):
            raise PermissionDenied("You can only delete logs for assigned members.")
        instance.delete()

    @action(detail=False, methods=["get"], url_path="daily-summary")
    def daily_summary(self, request):
        date_raw = (request.query_params.get("date") or "").strip()
        if date_raw:
            try:
                target_date = date.fromisoformat(date_raw)
            except ValueError as exc:
                raise ValidationError({"date": "Use YYYY-MM-DD."}) from exc
        else:
            target_date = timezone.localdate()

        member_obj = None
        if request.user.role == "member":
            member_obj = _related(request.user, "member_profile")
        elif request.query_params.get("member"):
            member_obj = Member.objects.filter(pk=request.query_params["member"]).first()
            if request.user.role == "trainer" and member_obj and not _trainer_owns_member(request.user, member_obj):
                raise PermissionDenied("You can only view summaries for assigned members.")

        active_plan = (
            DietPlan.objects.filter(member=member_obj).prefetch_related("meals").order_by("-created_at", "-id").first()
            if member_obj
            else None
        )
        planned_cal = int(active_plan.calories_target) if (active_plan and active_plan.calories_target) else 2000
        planned = {
            "diet_plan_id": active_plan.id if active_plan else None,
            "diet_plan_name": active_plan.name if active_plan else None,
            "calories": planned_cal,
            "carbs_g": round((planned_cal * 0.45) / 4),
            "protein_g": round((planned_cal * 0.30) / 4),
            "fats_g": round((planned_cal * 0.25) / 9),
            "meals_planned_count": active_plan.meals.count() if active_plan else 0,
        }

        logs_qs = self.get_queryset().filter(logged_date=target_date)
        if member_obj is not None:
            logs_qs = logs_qs.filter(member=member_obj)
        logs = list(logs_qs)
        eaten_cal = sum(log.calories for log in logs)
        eaten_protein = round(float(sum(log.protein_g for log in logs)), 1)
        eaten_carbs = round(float(sum(log.carbs_g for log in logs)), 1)
        eaten_fats = round(float(sum(log.fats_g for log in logs)), 1)

        return Response({
            "date": target_date.isoformat(),
            "planned": planned,
            "eaten": {
                "calories": eaten_cal,
                "protein_g": eaten_protein,
                "carbs_g": eaten_carbs,
                "fats_g": eaten_fats,
                "meals_logged_count": len(logs),
            },
            "remaining": {
                "calories": planned_cal - eaten_cal,
                "protein_g": round(planned["protein_g"] - eaten_protein, 1),
                "carbs_g": round(planned["carbs_g"] - eaten_carbs, 1),
                "fats_g": round(planned["fats_g"] - eaten_fats, 1),
            },
            "adherence_pct": min(200, round((eaten_cal / planned_cal) * 100)) if planned_cal > 0 else 0,
            "logs": MealLogSerializer(logs, many=True).data,
        })


class RetentionDashboardView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        try:
            inactive_days = max(1, int(request.query_params.get("inactive_days", 14)))
            birthday_days = max(0, int(request.query_params.get("birthday_days", 14)))
        except ValueError as exc:
            raise ValidationError({"detail": "inactive_days and birthday_days must be integers."}) from exc
        return Response(
            build_retention_dashboard(
                inactive_days=inactive_days,
                birthday_days=birthday_days,
            )
        )


class RetentionReminderView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        member_id = request.data.get("member_id")
        reminder_type = (request.data.get("reminder_type") or "churn").strip().lower()
        custom_message = (request.data.get("custom_message") or "").strip()
        if reminder_type not in {"churn", "inactive", "birthday"}:
            raise ValidationError({"reminder_type": "Choose churn, inactive, or birthday."})
        member = Member.objects.select_related("user").filter(pk=member_id).first()
        if member is None:
            raise ValidationError({"member_id": "Member not found."})
        notif = send_retention_reminder(member, reminder_type=reminder_type, custom_message=custom_message)
        return Response({
            "sent": notif is not None,
            "member_id": member.id,
            "username": member.user.username,
            "reminder_type": reminder_type,
        })


class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer
    permission_classes = [IsAdmin]

    def get_queryset(self):
        return Expense.objects.select_related("recorded_by").order_by("-expense_date", "-id")

    def perform_create(self, serializer):
        serializer.save(recorded_by=self.request.user)

    @action(detail=False, methods=["get"], url_path="income-vs-expense")
    def income_vs_expense(self, request):
        try:
            months = max(1, min(24, int(request.query_params.get("months", 6))))
        except ValueError as exc:
            raise ValidationError({"months": "Must be an integer from 1 to 24."}) from exc

        today = timezone.localdate().replace(day=1)
        month_keys = []
        for offset in range(months - 1, -1, -1):
            dt = today - relativedelta(months=offset)
            month_keys.append(dt.strftime("%Y-%m"))
        earliest = today - relativedelta(months=months - 1)

        income_map = {
            row["m"].strftime("%Y-%m"): Decimal(row["total"] or 0).quantize(Decimal("0.01"))
            for row in Payment.objects.filter(status="paid", payment_date__gte=earliest)
            .annotate(m=TruncMonth("payment_date"))
            .values("m")
            .annotate(total=Sum("amount"))
            if row["m"] is not None
        }
        expense_map = {
            row["m"].strftime("%Y-%m"): Decimal(row["total"] or 0).quantize(Decimal("0.01"))
            for row in Expense.objects.filter(expense_date__gte=earliest)
            .annotate(m=TruncMonth("expense_date"))
            .values("m")
            .annotate(total=Sum("amount"))
            if row["m"] is not None
        }

        series = []
        total_income = Decimal("0.00")
        total_expense = Decimal("0.00")
        for key in month_keys:
            inc = income_map.get(key, Decimal("0.00"))
            exp = expense_map.get(key, Decimal("0.00"))
            total_income += inc
            total_expense += exp
            series.append({
                "month": key,
                "income": str(inc),
                "expense": str(exp),
                "net": str((inc - exp).quantize(Decimal("0.01"))),
            })

        return Response({
            "months": months,
            "total_income": str(total_income.quantize(Decimal("0.01"))),
            "total_expense": str(total_expense.quantize(Decimal("0.01"))),
            "net_profit": str((total_income - total_expense).quantize(Decimal("0.01"))),
            "series": series,
        })


class BadgeViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = BadgeDefinitionSerializer
    permission_classes = [IsAuthenticated]
    queryset = BadgeDefinition.objects.all()

    @action(detail=False, methods=["get"], url_path="my")
    def my_badges(self, request):
        member = _related(request.user, "member_profile")
        if member is None:
            return Response({"earned_count": 0, "total_badges": self.get_queryset().count(), "results": []})
        evaluate_member_badges(member)
        earned_map = {
            mb.badge_id: mb
            for mb in MemberBadge.objects.filter(member=member).select_related("badge")
        }
        items = []
        for badge in self.get_queryset():
            mb = earned_map.get(badge.id)
            items.append({
                "id": badge.id,
                "slug": badge.slug,
                "title": badge.title,
                "description": badge.description,
                "icon": badge.icon,
                "threshold": badge.threshold,
                "earned": mb is not None,
                "earned_at": mb.earned_at.isoformat() if mb else None,
            })
        return Response({
            "earned_count": len(earned_map),
            "total_badges": len(items),
            "results": items,
        })


class ChallengeViewSet(viewsets.ModelViewSet):
    serializer_class = GymChallengeSerializer

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS") or getattr(self, "action", None) in (
            "join",
            "log_progress",
        ):
            return [IsAuthenticated()]
        return [IsAdminOrTrainer()]

    def get_queryset(self):
        return GymChallenge.objects.select_related("created_by").prefetch_related("participants").order_by("-start_date", "-id")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"], url_path="join")
    def join(self, request, pk=None):
        if request.user.role != "member":
            raise PermissionDenied("Only members can join challenges.")
        member = _related(request.user, "member_profile")
        challenge = self.get_object()
        entry, _ = ChallengeParticipant.objects.get_or_create(challenge=challenge, member=member)
        if challenge.metric == "attendance":
            visits = Attendance.objects.filter(
                member=member,
                status="present",
                date__range=(challenge.start_date, challenge.end_date),
            ).count()
            entry.progress_value = visits
            entry.completed = visits >= challenge.target_value
            entry.save(update_fields=["progress_value", "completed"])
            evaluate_member_badges(member)
        return Response(self.get_serializer(challenge).data)

    @action(detail=True, methods=["post"], url_path="log-progress")
    def log_progress(self, request, pk=None):
        if request.user.role != "member":
            raise PermissionDenied("Only members can log challenge progress.")
        member = _related(request.user, "member_profile")
        challenge = self.get_object()
        entry, _ = ChallengeParticipant.objects.get_or_create(challenge=challenge, member=member)
        try:
            delta = int(request.data.get("delta", 1))
        except (TypeError, ValueError) as exc:
            raise ValidationError({"delta": "Must be a positive integer."}) from exc
        if delta < 1:
            raise ValidationError({"delta": "Must be at least 1."})
        entry.progress_value += delta
        entry.completed = entry.progress_value >= challenge.target_value
        entry.save(update_fields=["progress_value", "completed"])
        evaluate_member_badges(member)
        return Response(self.get_serializer(challenge).data)


class TrainerReviewViewSet(viewsets.ModelViewSet):
    serializer_class = TrainerReviewSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = TrainerReview.objects.select_related("member__user", "trainer__user")
        trainer_id = self.request.query_params.get("trainer")
        if trainer_id:
            qs = qs.filter(trainer_id=trainer_id)
        if self.request.user.role == "trainer":
            trainer = _related(self.request.user, "trainer_profile")
            return qs.filter(trainer=trainer) if trainer else qs.none()
        return qs

    def perform_create(self, serializer):
        if self.request.user.role != "member":
            raise PermissionDenied("Only members can submit trainer ratings.")
        member = _related(self.request.user, "member_profile")
        if member is None:
            raise PermissionDenied("No member profile found.")
        trainer = serializer.validated_data["trainer"]
        existing = TrainerReview.objects.filter(member=member, trainer=trainer).first()
        if existing is not None:
            for field in ("rating", "communication_score", "punctuality_score", "knowledge_score", "feedback"):
                if field in serializer.validated_data:
                    setattr(existing, field, serializer.validated_data[field])
            existing.save()
            serializer.instance = existing
            return
        serializer.save(member=member)


class ProgressPhotoViewSet(viewsets.ModelViewSet):
    serializer_class = ProgressPhotoSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = ProgressPhoto.objects.select_related("member__user").order_by("-taken_at", "-id")
        user = self.request.user
        if user.role == "member":
            return qs.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return qs.filter(member__assigned_trainer=trainer) if trainer else qs.none()
        member_id = self.request.query_params.get("member")
        return qs.filter(member_id=member_id) if member_id else qs

    def perform_create(self, serializer):
        if self.request.user.role != "member":
            raise PermissionDenied("Members upload their own progress photos.")
        member = _related(self.request.user, "member_profile")
        if member is None:
            raise PermissionDenied("No member profile found.")
        serializer.save(member=member)

    def perform_destroy(self, instance):
        if self.request.user.role == "member" and instance.member.user_id != self.request.user.id:
            raise PermissionDenied("You can only delete your own photos.")
        instance.delete()


class MemberGoalViewSet(viewsets.ModelViewSet):
    serializer_class = MemberGoalSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = MemberGoal.objects.select_related("member__user")
        user = self.request.user
        if user.role == "member":
            return qs.filter(member__user=user)
        if user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            return qs.filter(member__assigned_trainer=trainer) if trainer else qs.none()
        return qs

    def perform_create(self, serializer):
        if self.request.user.role != "member":
            raise PermissionDenied("Members create their own personal goals.")
        member = _related(self.request.user, "member_profile")
        goal = serializer.save(member=member)
        if goal.status == "completed":
            goal.completed_at = timezone.now()
            goal.save(update_fields=["completed_at"])
            evaluate_member_badges(member)

    def perform_update(self, serializer):
        if self.request.user.role == "member" and serializer.instance.member.user_id != self.request.user.id:
            raise PermissionDenied("You can only update your own goals.")
        goal = serializer.save()
        if goal.status == "completed" and goal.completed_at is None:
            goal.completed_at = timezone.now()
            goal.save(update_fields=["completed_at"])
            evaluate_member_badges(goal.member)

    def perform_destroy(self, instance):
        if self.request.user.role == "member" and instance.member.user_id != self.request.user.id:
            raise PermissionDenied("You can only delete your own goals.")
        instance.delete()


def _compute_epley_1rm(weight_kg, reps):
    w = Decimal(weight_kg or 0)
    r = int(reps or 0)
    if w <= 0 or r <= 0:
        return Decimal("0.00")
    if r == 1:
        return w.quantize(Decimal("0.01"))
    return (w * (Decimal("1.00") + Decimal(r) / Decimal("30.00"))).quantize(Decimal("0.01"))


class WorkoutLogViewSet(viewsets.ModelViewSet):
    serializer_class = WorkoutLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = WorkoutLog.objects.select_related("member__user", "workout_plan", "exercise").order_by(
            "-logged_date", "-id"
        )
        user = self.request.user
        if user.role == "member":
            qs = qs.filter(member__user=user)
        elif user.role == "trainer":
            trainer = _related(user, "trainer_profile")
            qs = qs.filter(member__assigned_trainer=trainer) if trainer else qs.none()
        member_id = self.request.query_params.get("member")
        if member_id and user.role in ("admin", "trainer"):
            qs = qs.filter(member_id=member_id)
        exercise_name = (self.request.query_params.get("exercise_name") or "").strip()
        if exercise_name:
            qs = qs.filter(exercise_name__iexact=exercise_name)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            if member is None:
                raise PermissionDenied("No member profile found.")
        else:
            member = serializer.validated_data.get("member")
            if member is None:
                raise ValidationError({"member": "Member is required when trainer/admin logs a workout."})

        weight_kg = Decimal(serializer.validated_data.get("weight_kg") or 0).quantize(Decimal("0.01"))
        reps_completed = int(serializer.validated_data.get("reps_completed") or 1)
        exercise_name = serializer.validated_data["exercise_name"]
        est_1rm = _compute_epley_1rm(weight_kg, reps_completed)

        prior_qs = WorkoutLog.objects.filter(
            member=member,
            exercise_name__iexact=exercise_name,
            weight_kg__gt=0,
        )
        is_pr = False
        if weight_kg > 0:
            best_prior_weight = max((row.weight_kg for row in prior_qs), default=Decimal("0.00"))
            best_prior_1rm = max((row.estimated_1rm for row in prior_qs), default=Decimal("0.00"))
            is_pr = (not prior_qs.exists()) or weight_kg > best_prior_weight or est_1rm > best_prior_1rm

        serializer.save(
            member=member,
            weight_kg=weight_kg,
            estimated_1rm=est_1rm,
            is_pr=is_pr,
        )

    def perform_destroy(self, instance):
        if self.request.user.role == "member" and instance.member.user_id != self.request.user.id:
            raise PermissionDenied("You can only delete your own workout logs.")
        instance.delete()

    @action(detail=False, methods=["get"], url_path="personal-records")
    def personal_records(self, request):
        user = request.user
        if user.role == "member":
            member = _related(user, "member_profile")
            if member is None:
                return Response([])
            logs = WorkoutLog.objects.filter(member=member)
        else:
            logs = self.get_queryset()
        grouped = {}
        for log in logs.order_by("-weight_kg", "-estimated_1rm", "-logged_date", "-id"):
            key = log.exercise_name.strip().lower()
            entry = grouped.get(key)
            if entry is None:
                grouped[key] = {
                    "exercise_name": log.exercise_name,
                    "best_weight_kg": log.weight_kg,
                    "best_estimated_1rm": log.estimated_1rm,
                    "best_sets": log.sets_completed,
                    "best_reps": log.reps_completed,
                    "achieved_on": log.logged_date,
                    "total_logs": 1,
                }
            else:
                entry["total_logs"] += 1
                if log.estimated_1rm > entry["best_estimated_1rm"]:
                    entry["best_estimated_1rm"] = log.estimated_1rm
        results = sorted(
            grouped.values(),
            key=lambda item: (item["best_weight_kg"], item["best_estimated_1rm"]),
            reverse=True,
        )
        return Response(results)

