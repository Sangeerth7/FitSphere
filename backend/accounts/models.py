from decimal import Decimal
import uuid

from django.db import models
from django.db.models import Sum
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator
from django.utils import timezone


class User(AbstractUser):
    ROLE_CHOICES = [
        ("admin", "Admin"),
        ("trainer", "Trainer"),
        ("member", "Member"),
    ]

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="member")
    phone = models.CharField(max_length=15, blank=True, null=True)
    profile_image = models.ImageField(upload_to="profile_images/", blank=True, null=True)

    def __str__(self):
        return self.username


class Member(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="member_profile"
    )

    phone = models.CharField(max_length=15, blank=True, null=True)
    age = models.PositiveIntegerField(blank=True, null=True)
    date_of_birth = models.DateField(blank=True, null=True)
    gender = models.CharField(max_length=10, blank=True, null=True)

    height = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0.1)],
        blank=True,
        null=True
    )

    weight = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0.1)],
        blank=True,
        null=True
    )

    address = models.TextField(blank=True, null=True)
    goal = models.CharField(max_length=50, blank=True, null=True)

    ACTIVITY_LEVEL_CHOICES = [
        ("sedentary", "Sedentary"),
        ("light", "Light"),
        ("moderate", "Moderate"),
        ("high", "High"),
        ("very_high", "Very High"),
    ]

    FITNESS_LEVEL_CHOICES = [
        ("beginner", "Beginner"),
        ("intermediate", "Intermediate"),
        ("advanced", "Advanced"),
    ]

    DIET_PREFERENCE_CHOICES = [
        ("vegetarian", "Vegetarian"),
        ("non_vegetarian", "Non-Vegetarian"),
        ("vegan", "Vegan"),
        ("eggetarian", "Eggetarian"),
    ]

    activity_level = models.CharField(
        max_length=20,
        choices=ACTIVITY_LEVEL_CHOICES,
        default="moderate",
    )

    fitness_level = models.CharField(
        max_length=20,
        choices=FITNESS_LEVEL_CHOICES,
        default="beginner",
    )

    diet_preference = models.CharField(
        max_length=20,
        choices=DIET_PREFERENCE_CHOICES,
        default="non_vegetarian",
    )

    dietary_restrictions = models.TextField(
        blank=True,
        null=True,
    )

    injuries = models.TextField(blank=True, default="")
    medical_conditions = models.TextField(blank=True, default="")
    medications = models.TextField(blank=True, default="")
    health_screening_updated_at = models.DateTimeField(blank=True, null=True)

    assigned_trainer = models.ForeignKey(
        "Trainer",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_members",
    )

    is_active = models.BooleanField(default=True)
    qr_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)

    join_date = models.DateField(default=timezone.localdate)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.user.username


class Trainer(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="trainer_profile"
    )

    specialization = models.CharField(max_length=100)

    experience = models.PositiveIntegerField(
        help_text="Years of experience"
    )

    qualification = models.CharField(max_length=150)

    salary = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)]
    )

    availability = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.user.username


class MembershipPlan(models.Model):
    TIER_CHOICES = [
        ("silver", "Silver"),
        ("gold", "Gold"),
        ("platinum", "Platinum"),
    ]

    name = models.CharField(max_length=100)

    tier = models.CharField(
        max_length=20,
        choices=TIER_CHOICES,
        default="silver",
    )

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(1)]
    )

    duration_months = models.PositiveIntegerField(
        validators=[MinValueValidator(1)]
    )

    description = models.TextField(blank=True, null=True)

    benefits = models.JSONField(default=list, blank=True)

    active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class MembershipEnrollment(models.Model):
    STATUS_CHOICES = [
        ("pending_payment", "Pending Payment"),
        ("active", "Active"),
        ("frozen", "Frozen"),
        ("expired", "Expired"),
        ("cancelled", "Cancelled"),
    ]

    member = models.ForeignKey(
        Member,
        on_delete=models.PROTECT,
        related_name="enrollments"
    )

    plan = models.ForeignKey(
        MembershipPlan,
        on_delete=models.PROTECT,
        related_name="enrollments"
    )

    start_date = models.DateField()
    end_date = models.DateField()

    discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(0)],
    )

    gst_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("18.00"),
        validators=[MinValueValidator(0)],
    )

    renewed_from = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="renewals",
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="pending_payment"
    )
    frozen_from = models.DateField(null=True, blank=True)
    frozen_until = models.DateField(null=True, blank=True)
    freeze_reason = models.CharField(max_length=200, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def subtotal_amount(self):
        return Decimal(self.plan.price).quantize(Decimal("0.01"))

    @property
    def taxable_amount(self):
        taxable = self.subtotal_amount - Decimal(self.discount_amount or 0)
        return max(Decimal("0.00"), taxable).quantize(Decimal("0.01"))

    @property
    def gst_amount(self):
        rate = Decimal(self.gst_rate or 0)
        return (self.taxable_amount * rate / Decimal("100.00")).quantize(Decimal("0.01"))

    @property
    def total_amount(self):
        return (self.taxable_amount + self.gst_amount).quantize(Decimal("0.01"))

    @property
    def paid_amount(self):
        total = self.payments.filter(status="paid").aggregate(total=Sum("amount"))["total"]
        return Decimal(total or 0).quantize(Decimal("0.01"))

    @property
    def due_amount(self):
        return max(Decimal("0.00"), self.total_amount - self.paid_amount).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.member.user.username} - {self.plan.name}"


class Payment(models.Model):
    PAYMENT_METHODS = [
        ("cash", "Cash"),
        ("upi", "UPI"),
        ("card", "Card"),
        ("razorpay", "Razorpay Online"),
    ]

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("paid", "Paid"),
        ("failed", "Failed"),
    ]

    enrollment = models.ForeignKey(
        MembershipEnrollment,
        on_delete=models.PROTECT,
        related_name="payments"
    )

    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(1)]
    )

    payment_method = models.CharField(
        max_length=20,
        choices=PAYMENT_METHODS
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="pending"
    )

    transaction_id = models.CharField(
        max_length=64,
        unique=True,
        blank=True,
        null=True,
    )

    receipt_number = models.CharField(
        max_length=64,
        unique=True,
        blank=True,
        null=True,
    )

    gateway_provider = models.CharField(max_length=30, blank=True, default="")
    gateway_order_id = models.CharField(max_length=100, unique=True, blank=True, null=True)
    gateway_payment_id = models.CharField(max_length=100, unique=True, blank=True, null=True)
    gateway_signature = models.CharField(max_length=255, blank=True, default="")

    notes = models.TextField(blank=True, default="")

    payment_date = models.DateField(default=timezone.localdate)

    paid_at = models.DateTimeField(blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def ensure_payment_metadata(self):
        if self.gateway_payment_id and not self.transaction_id:
            self.transaction_id = self.gateway_payment_id
        if not self.transaction_id:
            self.transaction_id = f"TXN-{uuid.uuid4().hex[:12].upper()}"
        if self.status == "paid":
            if not self.paid_at:
                self.paid_at = timezone.now()
            if not self.receipt_number:
                date_part = timezone.localdate().strftime("%Y%m%d")
                self.receipt_number = f"FS-{date_part}-{uuid.uuid4().hex[:6].upper()}"

    def sync_enrollment_status(self):
        if self.status != "paid":
            return
        enrollment = self.enrollment
        if enrollment.due_amount <= Decimal("0.00") and enrollment.status == "pending_payment":
            enrollment.status = "active"
            enrollment.save(update_fields=["status"])

    def save(self, *args, **kwargs):
        self.ensure_payment_metadata()
        super().save(*args, **kwargs)
        self.sync_enrollment_status()

    def __str__(self):
        return f"{self.enrollment.member.user.username} - ₹{self.amount}"


class Attendance(models.Model):
    STATUS_CHOICES = [
        ("present", "Present"),
        ("absent", "Absent"),
    ]

    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="attendance_records"
    )

    date = models.DateField(default=timezone.localdate)

    check_in = models.TimeField()

    check_out = models.TimeField(
        blank=True,
        null=True
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="present"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["member", "date"],
                name="unique_member_attendance"
            )
        ]

    def __str__(self):
        return f"{self.member.user.username} - {self.date}"


class WorkoutPlan(models.Model):
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name="workout_plans"
    )

    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="workout_plans"
    )

    title = models.CharField(max_length=100)

    description = models.TextField()

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.member.user.username} - {self.title}"


class Exercise(models.Model):
    workout = models.ForeignKey(
        WorkoutPlan,
        on_delete=models.CASCADE,
        related_name="exercises"
    )

    name = models.CharField(max_length=100)

    sets = models.PositiveIntegerField(
        validators=[MinValueValidator(1)]
    )

    reps = models.PositiveIntegerField(
        validators=[MinValueValidator(1)]
    )

    rest_seconds = models.PositiveIntegerField(
        default=60,
        validators=[MinValueValidator(0)]
    )

    notes = models.TextField(blank=True)

    def __str__(self):
        return self.name


class DietPlan(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="diet_plans"
    )

    name = models.CharField(max_length=100)

    goal = models.CharField(max_length=50)

    description = models.TextField(blank=True)

    calories_target = models.PositiveIntegerField(
        blank=True,
        null=True
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.member.user.username} - {self.name}"


class DietMeal(models.Model):
    MEAL_TYPE_CHOICES = [
        ("breakfast", "Breakfast"),
        ("mid_morning", "Mid-Morning"),
        ("lunch", "Lunch"),
        ("evening_snack", "Evening Snack"),
        ("dinner", "Dinner"),
    ]

    diet_plan = models.ForeignKey(
        DietPlan,
        on_delete=models.CASCADE,
        related_name="meals"
    )

    meal_type = models.CharField(
        max_length=30,
        choices=MEAL_TYPE_CHOICES
    )

    food = models.CharField(max_length=200)

    quantity = models.CharField(
        max_length=100,
        blank=True
    )

    notes = models.TextField(blank=True)

    def __str__(self):
        return f"{self.diet_plan.name} - {self.get_meal_type_display()}"


class ProgressLog(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="progress_logs",
    )
    recorded_at = models.DateField(default=timezone.localdate)
    weight = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0.1)],
    )
    height = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0.1)],
        blank=True,
        null=True,
    )
    bmi = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        blank=True,
        null=True,
    )
    body_fat_pct = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(0)],
        blank=True,
        null=True,
    )
    chest_cm = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    waist_cm = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    hips_cm = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    arms_cm = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    notes = models.TextField(blank=True, default="")
    recorded_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_progress_logs",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["recorded_at", "id"]

    def save(self, *args, **kwargs):
        effective_height = self.height or self.member.height
        if effective_height and self.weight:
            height_m = Decimal(effective_height) / Decimal("100.00")
            if height_m > 0:
                self.bmi = (Decimal(self.weight) / (height_m * height_m)).quantize(Decimal("0.01"))
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.member.user.username} - {self.recorded_at} ({self.weight} kg)"


class Announcement(models.Model):
    AUDIENCE_CHOICES = [
        ("all", "Everyone"),
        ("members", "Members Only"),
        ("trainers", "Trainers Only"),
    ]

    title = models.CharField(max_length=160)
    message = models.TextField()
    audience = models.CharField(max_length=20, choices=AUDIENCE_CHOICES, default="all")
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_announcements",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"[{self.audience}] {self.title}"


class Notification(models.Model):
    CATEGORY_CHOICES = [
        ("expiry_reminder", "Membership Expiry"),
        ("membership_expired", "Membership Expired"),
        ("payment", "Payment & Billing"),
        ("workout", "Workout Plan"),
        ("diet", "Diet Plan"),
        ("trainer", "Trainer Assignment"),
        ("booking", "Session Booking"),
        ("chat", "Coach Message"),
        ("announcement", "Announcement"),
        ("system", "System"),
    ]

    recipient = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default="system")
    title = models.CharField(max_length=160)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    dedupe_key = models.CharField(max_length=120, blank=True, default="", db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.recipient.username}: {self.title}"


class GymSession(models.Model):
    SESSION_TYPES = [
        ("group_class", "Group Class"),
        ("personal_training", "1-on-1 Personal Training"),
    ]

    CATEGORY_CHOICES = [
        ("strength", "Strength"),
        ("hiit", "HIIT"),
        ("yoga", "Yoga"),
        ("cardio", "Cardio & Spin"),
        ("mobility", "Mobility"),
        ("pt", "Personal Training"),
    ]

    STATUS_CHOICES = [
        ("scheduled", "Scheduled"),
        ("completed", "Completed"),
        ("cancelled", "Cancelled"),
    ]

    title = models.CharField(max_length=120)
    session_type = models.CharField(max_length=25, choices=SESSION_TYPES, default="group_class")
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default="strength")
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="gym_sessions",
    )
    date = models.DateField(default=timezone.localdate)
    start_time = models.TimeField()
    end_time = models.TimeField()
    capacity = models.PositiveIntegerField(default=12, validators=[MinValueValidator(1)])
    location = models.CharField(max_length=80, blank=True, default="Main Gym Floor")
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="scheduled")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date", "start_time", "id"]

    @property
    def booked_count(self):
        return self.bookings.filter(status__in=["booked", "attended"]).count()

    @property
    def seats_left(self):
        return max(0, self.capacity - self.booked_count)

    def __str__(self):
        return f"{self.title} ({self.date} {self.start_time})"


class SessionBooking(models.Model):
    STATUS_CHOICES = [
        ("booked", "Booked"),
        ("waitlisted", "Waitlisted"),
        ("attended", "Attended"),
        ("cancelled", "Cancelled"),
        ("no_show", "No Show"),
    ]

    session = models.ForeignKey(
        GymSession,
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="session_bookings",
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="booked")
    notes = models.TextField(blank=True, default="")
    booked_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-booked_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["session", "member"],
                name="unique_member_session_booking",
            )
        ]

    def __str__(self):
        return f"{self.member.user.username} -> {self.session.title} ({self.status})"


class CoachMessage(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="coach_messages",
    )
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name="coach_messages",
    )
    sender = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="sent_coach_messages",
    )
    body = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.sender.username}: {self.body[:40]}"


class WorkoutTemplate(models.Model):
    title = models.CharField(max_length=120)
    goal = models.CharField(max_length=50, default="general_fitness")
    fitness_level = models.CharField(max_length=20, default="beginner")
    description = models.TextField(blank=True, default="")
    exercises = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="workout_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.title


class DietTemplate(models.Model):
    name = models.CharField(max_length=120)
    goal = models.CharField(max_length=50, default="general_fitness")
    calories_target = models.PositiveIntegerField(default=2200)
    description = models.TextField(blank=True, default="")
    meals = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="diet_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.name


class CoachAdjustment(models.Model):
    TRIGGER_CHOICES = [
        ("weight_stall", "Weight Stall"),
        ("attendance_drop", "Attendance Drop"),
        ("both", "Weight Stall & Attendance Drop"),
    ]
    TYPE_CHOICES = [
        ("calorie", "Calorie Adjustment"),
        ("training_volume", "Training Volume Adjustment"),
        ("both", "Calorie & Training Volume"),
    ]
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
    ]

    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="coach_adjustments",
    )
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="coach_adjustments",
    )
    week_start = models.DateField()
    week_end = models.DateField()
    trigger_reason = models.CharField(max_length=24, choices=TRIGGER_CHOICES)
    adjustment_type = models.CharField(max_length=24, choices=TYPE_CHOICES)
    current_calories = models.PositiveIntegerField(null=True, blank=True)
    proposed_calories = models.PositiveIntegerField(null=True, blank=True)
    current_weekly_sets = models.PositiveIntegerField(null=True, blank=True)
    proposed_volume_delta_pct = models.IntegerField(default=0)
    rationale = models.TextField()
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="pending")
    trainer_notes = models.TextField(blank=True, default="")
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_coach_adjustments",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        unique_together = ("member", "week_start")

    def __str__(self):
        return f"{self.member.user.username} ({self.week_start}: {self.status})"


class WeeklyCoachSummary(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="weekly_coach_summaries",
    )
    week_start = models.DateField()
    week_end = models.DateField()
    weight_start = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    weight_end = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    weight_delta = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    attendance_count = models.PositiveIntegerField(default=0)
    target_sessions = models.PositiveIntegerField(default=3)
    summary_text = models.TextField()
    sent_notification = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-week_start", "-id"]
        unique_together = ("member", "week_start")

    def __str__(self):
        return f"{self.member.user.username} week {self.week_start}"


class FoodItem(models.Model):
    CATEGORY_CHOICES = [
        ("kerala", "Kerala"),
        ("indian", "Indian"),
        ("protein", "Protein"),
        ("snack", "Snack"),
        ("beverage", "Beverage"),
        ("fruit", "Fruit"),
    ]

    name = models.CharField(max_length=120, unique=True)
    category = models.CharField(max_length=24, choices=CATEGORY_CHOICES, default="kerala")
    serving_description = models.CharField(max_length=80, default="1 serving")
    calories = models.PositiveIntegerField()
    protein_g = models.DecimalField(max_digits=6, decimal_places=1, default=Decimal("0.0"))
    carbs_g = models.DecimalField(max_digits=6, decimal_places=1, default=Decimal("0.0"))
    fats_g = models.DecimalField(max_digits=6, decimal_places=1, default=Decimal("0.0"))
    is_vegetarian = models.BooleanField(default=True)
    is_custom = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name", "id"]

    def __str__(self):
        return f"{self.name} ({self.calories} kcal)"


class MealLog(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="meal_logs",
    )
    diet_plan = models.ForeignKey(
        DietPlan,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meal_logs",
    )
    food_item = models.ForeignKey(
        FoodItem,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meal_logs",
    )
    logged_date = models.DateField(default=timezone.localdate)
    meal_type = models.CharField(max_length=30, choices=DietMeal.MEAL_TYPE_CHOICES, default="breakfast")
    food_name = models.CharField(max_length=160)
    quantity = models.CharField(max_length=80, default="1 serving")
    servings = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.00"))
    calories = models.PositiveIntegerField(default=0)
    protein_g = models.DecimalField(max_digits=6, decimal_places=1, default=Decimal("0.0"))
    carbs_g = models.DecimalField(max_digits=6, decimal_places=1, default=Decimal("0.0"))
    fats_g = models.DecimalField(max_digits=6, decimal_places=1, default=Decimal("0.0"))
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-logged_date", "-id"]

    def __str__(self):
        return f"{self.member.user.username}: {self.food_name} ({self.calories} kcal)"


class Expense(models.Model):
    CATEGORY_CHOICES = [
        ("rent", "Rent & Facility"),
        ("salaries", "Staff & Trainer Salaries"),
        ("equipment", "Equipment & Repairs"),
        ("utilities", "Electricity & Utilities"),
        ("marketing", "Marketing"),
        ("maintenance", "Cleaning & Maintenance"),
        ("other", "Other"),
    ]

    title = models.CharField(max_length=120)
    category = models.CharField(max_length=24, choices=CATEGORY_CHOICES, default="other")
    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(1)],
    )
    expense_date = models.DateField(default=timezone.localdate)
    notes = models.TextField(blank=True, default="")
    recorded_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_expenses",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-expense_date", "-id"]

    def __str__(self):
        return f"{self.title} (₹{self.amount})"


class BadgeDefinition(models.Model):
    slug = models.SlugField(max_length=60, unique=True)
    title = models.CharField(max_length=80)
    description = models.CharField(max_length=200)
    icon = models.CharField(max_length=40, default="award")
    threshold = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["threshold", "id"]

    def __str__(self):
        return self.title


class MemberBadge(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="earned_badges",
    )
    badge = models.ForeignKey(
        BadgeDefinition,
        on_delete=models.CASCADE,
        related_name="awards",
    )
    earned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-earned_at", "-id"]
        unique_together = ("member", "badge")

    def __str__(self):
        return f"{self.member.user.username}: {self.badge.title}"


class GymChallenge(models.Model):
    METRIC_CHOICES = [
        ("attendance", "Check-In Visits"),
        ("workouts", "Workout Sessions"),
        ("custom", "Custom Goal"),
    ]

    title = models.CharField(max_length=120)
    description = models.TextField(blank=True, default="")
    metric = models.CharField(max_length=24, choices=METRIC_CHOICES, default="attendance")
    target_value = models.PositiveIntegerField(default=12, validators=[MinValueValidator(1)])
    start_date = models.DateField(default=timezone.localdate)
    end_date = models.DateField()
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_challenges",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-start_date", "-id"]

    def __str__(self):
        return self.title


class ChallengeParticipant(models.Model):
    challenge = models.ForeignKey(
        GymChallenge,
        on_delete=models.CASCADE,
        related_name="participants",
    )
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="challenge_entries",
    )
    progress_value = models.PositiveIntegerField(default=0)
    completed = models.BooleanField(default=False)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-progress_value", "joined_at"]
        unique_together = ("challenge", "member")


class TrainerReview(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="trainer_reviews",
    )
    trainer = models.ForeignKey(
        Trainer,
        on_delete=models.CASCADE,
        related_name="reviews",
    )
    rating = models.PositiveSmallIntegerField(default=5)
    communication_score = models.PositiveSmallIntegerField(default=5)
    punctuality_score = models.PositiveSmallIntegerField(default=5)
    knowledge_score = models.PositiveSmallIntegerField(default=5)
    feedback = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        unique_together = ("member", "trainer")


class ProgressPhoto(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="progress_photos",
    )
    image = models.ImageField(upload_to="progress_photos/%Y/%m/")
    caption = models.CharField(max_length=160, blank=True, default="")
    taken_at = models.DateField(default=timezone.localdate)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-taken_at", "-id"]


class MemberGoal(models.Model):
    GOAL_TYPE_CHOICES = [
        ("weight", "Target Weight"),
        ("body_fat", "Body Fat %"),
        ("strength", "Strength PR"),
        ("attendance", "Monthly Visits"),
        ("custom", "Custom Goal"),
    ]
    STATUS_CHOICES = [
        ("active", "Active"),
        ("completed", "Completed"),
        ("missed", "Missed"),
    ]

    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="goals",
    )
    title = models.CharField(max_length=120)
    goal_type = models.CharField(max_length=20, choices=GOAL_TYPE_CHOICES, default="custom")
    current_value = models.DecimalField(max_digits=7, decimal_places=2, default=Decimal("0.00"))
    target_value = models.DecimalField(max_digits=7, decimal_places=2)
    unit = models.CharField(max_length=20, default="kg")
    target_date = models.DateField()
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default="active")
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["target_date", "-id"]


class WorkoutLog(models.Model):
    member = models.ForeignKey(
        Member,
        on_delete=models.CASCADE,
        related_name="workout_logs",
    )
    workout_plan = models.ForeignKey(
        WorkoutPlan,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="logs",
    )
    exercise = models.ForeignKey(
        Exercise,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="logs",
    )
    exercise_name = models.CharField(max_length=100)
    logged_date = models.DateField(default=timezone.localdate)
    sets_completed = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    reps_completed = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    weight_kg = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    estimated_1rm = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    is_pr = models.BooleanField(default=False)
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-logged_date", "-id"]

    def __str__(self):
        return f"{self.member.user.username} - {self.exercise_name} ({self.weight_kg} kg)"


