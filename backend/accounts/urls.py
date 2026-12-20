from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AdminReportsExportView,
    AdminReportsSummaryView,
    AnnouncementViewSet,
    AttendanceViewSet,
    ChangePasswordView,
    CoachAdjustmentViewSet,
    CoachMessageViewSet,
    DietPlanViewSet,
    DietTemplateViewSet,
    ExerciseViewSet,
    ExpenseViewSet,
    FoodItemViewSet,
    GenerateDietPlanView,
    GenerateWorkoutPlanView,
    GymSessionViewSet,
    LoginView,
    MeView,
    MealLogViewSet,
    MemberViewSet,
    MembershipEnrollmentViewSet,
    MembershipPlanViewSet,
    NotificationViewSet,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PaymentViewSet,
    ProgressLogViewSet,
    RegisterView,
    RetentionDashboardView,
    RetentionReminderView,
    BadgeViewSet,
    ChallengeViewSet,
    MemberGoalViewSet,
    ProgressPhotoViewSet,
    SessionBookingViewSet,
    TrainerReviewViewSet,
    TrainerDetailView,
    TrainerListCreateView,
    WeeklyCoachSummaryViewSet,
    WorkoutLogViewSet,
    WorkoutPlanViewSet,
    WorkoutTemplateViewSet,
)

router = DefaultRouter()
router.register(r"plans", MembershipPlanViewSet, basename="plans")
router.register(r"enrollments", MembershipEnrollmentViewSet, basename="enrollments")
router.register(r"payments", PaymentViewSet, basename="payments")
router.register(r"exercises", ExerciseViewSet, basename="exercises")
router.register(r"members", MemberViewSet, basename="members")
router.register(r"workouts", WorkoutPlanViewSet, basename="workouts")
router.register(r"attendance", AttendanceViewSet, basename="attendance")
router.register(r"diet-plans", DietPlanViewSet, basename="diet-plans")
router.register(r"progress", ProgressLogViewSet, basename="progress")
router.register(r"notifications", NotificationViewSet, basename="notifications")
router.register(r"announcements", AnnouncementViewSet, basename="announcements")
router.register(r"sessions", GymSessionViewSet, basename="sessions")
router.register(r"bookings", SessionBookingViewSet, basename="bookings")
router.register(r"coach-messages", CoachMessageViewSet, basename="coach-messages")
router.register(r"workout-templates", WorkoutTemplateViewSet, basename="workout-templates")
router.register(r"diet-templates", DietTemplateViewSet, basename="diet-templates")
router.register(r"coach/adjustments", CoachAdjustmentViewSet, basename="coach-adjustments")
router.register(r"coach/summaries", WeeklyCoachSummaryViewSet, basename="coach-summaries")
router.register(r"foods", FoodItemViewSet, basename="foods")
router.register(r"meal-logs", MealLogViewSet, basename="meal-logs")
router.register(r"expenses", ExpenseViewSet, basename="expenses")
router.register(r"badges", BadgeViewSet, basename="badges")
router.register(r"challenges", ChallengeViewSet, basename="challenges")
router.register(r"trainer-reviews", TrainerReviewViewSet, basename="trainer-reviews")
router.register(r"progress-photos", ProgressPhotoViewSet, basename="progress-photos")
router.register(r"goals", MemberGoalViewSet, basename="goals")
router.register(r"workout-logs", WorkoutLogViewSet, basename="workout-logs")

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("password-reset/", PasswordResetRequestView.as_view(), name="password-reset"),
    path("password-reset/confirm/", PasswordResetConfirmView.as_view(), name="password-reset-confirm"),
    path("me/", MeView.as_view(), name="me"),
    path("reports/summary/", AdminReportsSummaryView.as_view(), name="reports-summary"),
    path("reports/export/", AdminReportsExportView.as_view(), name="reports-export"),
    path("retention/dashboard/", RetentionDashboardView.as_view(), name="retention-dashboard"),
    path("retention/send-reminder/", RetentionReminderView.as_view(), name="retention-reminder"),

    # Generate personalized plans
    path(
        "members/<int:member_id>/generate-diet/",
        GenerateDietPlanView.as_view(),
        name="generate-diet",
    ),
    path(
        "members/<int:member_id>/generate-workout/",
        GenerateWorkoutPlanView.as_view(),
        name="generate-workout",
    ),

    # API ViewSets
    path("", include(router.urls)),

    # Trainer CRUD
    path("trainers/", TrainerListCreateView.as_view(), name="trainer-list"),
    path("trainers/<int:pk>/", TrainerDetailView.as_view(), name="trainer-detail"),
]
