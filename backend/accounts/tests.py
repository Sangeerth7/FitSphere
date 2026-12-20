from datetime import datetime, timedelta
from decimal import Decimal
import hashlib
import hmac
import io
import json
import zoneinfo
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.management import call_command
from django.db.models import ProtectedError
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from unittest.mock import patch

from .models import (
	Attendance,
	BadgeDefinition,
	CoachAdjustment,
	DietMeal,
	DietPlan,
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
	WeeklyCoachSummary,
	WorkoutLog,
	WorkoutPlan,
)
from .services.diet_recommender import (
	RecommendationInputError,
	calculate_calorie_target,
	recommend_diet,
)
from .services.workout_recommender import (
	WorkoutRecommendationError,
	recommend_workout,
)
from .services.ai_recommender import (
	recommend_diet_with_ai,
	recommend_workout_with_ai,
)
from .services.ollama_client import (
	OllamaResponseError,
	OllamaUnavailableError,
	generate_json,
)
from .services.recommendation_schemas import RecommendationValidationError, validate_diet_recommendation


class DietRecommendationTests(TestCase):
	def setUp(self):
		user = get_user_model().objects.create_user(
			username="diet-member",
			password="test-password",
		)
		self.member = self._create_member(user)

	@staticmethod
	def _create_member(user, **overrides):
		values = {
			"user": user,
			"age": 30,
			"height": 180,
			"weight": 80,
			"gender": "male",
			"goal": "maintenance",
			"activity_level": "moderate",
			"fitness_level": "intermediate",
			"diet_preference": "non_vegetarian",
			"dietary_restrictions": "",
		}
		values.update(overrides)
		return Member.objects.create(**values)

	def test_calorie_calculation_uses_bmr_activity_and_goal(self):
		self.member.goal = "weight_loss"
		self.member.save(update_fields=["goal"])

		self.assertEqual(calculate_calorie_target(self.member), 2350)

	def test_goals_change_calorie_target(self):
		maintenance = calculate_calorie_target(self.member)
		self.member.goal = "weight_loss"
		weight_loss = calculate_calorie_target(self.member)
		self.member.goal = "muscle_gain"
		muscle_gain = calculate_calorie_target(self.member)

		self.assertLess(weight_loss, maintenance)
		self.assertGreater(muscle_gain, maintenance)

	def test_diet_preferences_generate_different_meals(self):
		self.member.diet_preference = "vegetarian"
		self.member.save(update_fields=["diet_preference"])
		vegetarian = recommend_diet(self.member)
		vegetarian_foods = set(vegetarian.meals.values_list("food", flat=True))

		self.member.diet_preference = "vegan"
		self.member.save(update_fields=["diet_preference"])
		vegan = recommend_diet(self.member)
		vegan_foods = set(vegan.meals.values_list("food", flat=True))

		self.assertNotEqual(vegetarian_foods, vegan_foods)
		self.assertTrue(any("soy" in food.lower() for food in vegan_foods))

	def test_dietary_restrictions_remove_restricted_foods(self):
		self.member.diet_preference = "vegetarian"
		self.member.dietary_restrictions = "dairy"
		self.member.save(update_fields=["diet_preference", "dietary_restrictions"])

		diet_plan = recommend_diet(self.member)
		foods = " ".join(diet_plan.meals.values_list("food", flat=True)).lower()

		self.assertNotIn("milk", foods)
		self.assertNotIn("paneer", foods)

	def test_missing_required_data_is_rejected_without_creating_plan(self):
		self.member.age = None
		self.member.save(update_fields=["age"])

		with self.assertRaises(RecommendationInputError):
			recommend_diet(self.member)

		self.assertEqual(DietPlan.objects.count(), 0)

	def test_recommendation_creates_five_meals(self):
		diet_plan = recommend_diet(self.member)

		self.assertEqual(diet_plan.meals.count(), 5)


class WorkoutRecommendationTests(TestCase):
	def setUp(self):
		member_user = get_user_model().objects.create_user(
			username="workout-member",
			password="test-password",
		)
		trainer_user = get_user_model().objects.create_user(
			username="workout-trainer",
			password="test-password",
			role="trainer",
		)
		self.member = Member.objects.create(
			user=member_user,
			age=30,
			height=180,
			weight=80,
			gender="male",
			goal="general_fitness",
			activity_level="moderate",
			fitness_level="intermediate",
		)
		self.trainer = Trainer.objects.create(
			user=trainer_user,
			specialization="Strength training",
			experience=5,
			qualification="Certified trainer",
			salary=30000,
		)
		self.member.assigned_trainer = self.trainer
		self.member.save(update_fields=["assigned_trainer"])

	def test_different_goals_generate_different_plans(self):
		self.member.goal = "weight_loss"
		self.member.save(update_fields=["goal"])
		weight_loss = recommend_workout(self.member, self.trainer)
		self.member.goal = "muscle_gain"
		self.member.save(update_fields=["goal"])
		muscle_gain = recommend_workout(self.member, self.trainer)

		self.assertIn("Weight Loss", weight_loss.title)
		self.assertIn("Muscle Gain", muscle_gain.title)
		self.assertNotEqual(
			set(weight_loss.exercises.values_list("name", flat=True)),
			set(muscle_gain.exercises.values_list("name", flat=True)),
		)

	def test_fitness_level_changes_sets_reps_and_rest(self):
		beginner = recommend_workout(self.member, self.trainer)
		beginner_exercise = beginner.exercises.first()

		self.member.fitness_level = "advanced"
		self.member.save(update_fields=["fitness_level"])
		advanced = recommend_workout(self.member, self.trainer)
		advanced_exercise = advanced.exercises.first()

		self.assertEqual((beginner_exercise.sets, beginner_exercise.reps, beginner_exercise.rest_seconds), (3, 12, 60))
		self.assertEqual((advanced_exercise.sets, advanced_exercise.reps, advanced_exercise.rest_seconds), (4, 10, 45))

	def test_generated_plan_contains_weekly_exercises(self):
		plan = recommend_workout(self.member, self.trainer)

		self.assertIsInstance(plan, WorkoutPlan)
		self.assertEqual(plan.exercises.count(), 20)
		self.assertEqual(Exercise.objects.filter(workout=plan).count(), 20)
		self.assertTrue(all(exercise.notes.startswith("Day ") for exercise in plan.exercises.all()))
		self.assertTrue(any("Monday - Chest & Triceps" in exercise.notes for exercise in plan.exercises.all()))
		self.assertTrue(any("Tuesday - Back & Biceps" in exercise.notes for exercise in plan.exercises.all()))

	def test_missing_member_data_is_rejected_without_creating_plan(self):
		self.member.height = None
		self.member.save(update_fields=["height"])

		with self.assertRaises(WorkoutRecommendationError):
			recommend_workout(self.member, self.trainer)

		self.assertEqual(WorkoutPlan.objects.count(), 0)

	def test_workout_generation_succeeds_with_existing_trainer(self):
		plan = recommend_workout(self.member, self.trainer)

		self.assertEqual(plan.member, self.member)
		self.assertEqual(plan.trainer, self.trainer)
		self.assertEqual(plan.exercises.first().sets, 3)

	def test_workout_generation_requires_a_trainer(self):
		Trainer.objects.all().delete()

		with self.assertRaises(WorkoutRecommendationError):
			recommend_workout(self.member)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=False)
	def test_generate_workout_endpoint_returns_plan_summary(self):
		client = APIClient()
		client.force_authenticate(user=self.trainer.user)
		response = client.post(
			reverse("generate-workout", kwargs={"member_id": self.member.id}),
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(response.json()["exercise_count"], 20)
		self.assertEqual(WorkoutPlan.objects.get(id=response.json()["workout_plan_id"]).trainer, self.trainer)


class DietPlanAPITests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.member_user = get_user_model().objects.create_user(
			username="api-member",
			password="test-password",
			role="member",
		)
		self.admin_user = get_user_model().objects.create_user(
			username="api-admin",
			password="test-password",
			role="admin",
		)
		self.member = Member.objects.create(
			user=self.member_user,
			age=30,
			height=180,
			weight=80,
			gender="male",
			goal="maintenance",
			activity_level="moderate",
			fitness_level="intermediate",
			diet_preference="vegetarian",
		)
		self.plan = DietPlan.objects.create(
			member=self.member,
			name="Test Diet Plan",
			goal="maintenance",
			calories_target=2400,
		)
		DietMeal.objects.create(
			diet_plan=self.plan,
			meal_type="breakfast",
			food="Oats",
			quantity="1 bowl",
		)

	def test_authenticated_user_can_list_diet_plans(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.get(reverse("diet-plans-list"))

		self.assertEqual(response.status_code, 200)
		self.assertEqual(response.data["count"], 1)

	def test_retrieve_includes_associated_meals(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.get(
			reverse("diet-plans-detail", kwargs={"pk": self.plan.id})
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(len(response.data["meals"]), 1)
		self.assertEqual(response.data["meals"][0]["food"], "Oats")

	def test_unauthenticated_user_cannot_read_diet_plans(self):
		response = self.client.get(reverse("diet-plans-list"))

		self.assertEqual(response.status_code, 401)

	def test_member_cannot_create_diet_plan(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("diet-plans-list"),
			{"member": self.member.id, "name": "Blocked", "goal": "maintenance"},
		)

		self.assertEqual(response.status_code, 403)

	def test_admin_can_create_diet_plan(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.post(
			reverse("diet-plans-list"),
			{"member": self.member.id, "name": "Admin Plan", "goal": "maintenance"},
		)

		self.assertEqual(response.status_code, 201)

	def test_existing_diet_generation_endpoint_still_works(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("generate-diet", kwargs={"member_id": self.member.id})
		)

		self.assertEqual(response.status_code, 200)
		self.assertTrue(response.data["diet_plan_id"])

	def test_member_only_sees_latest_workout_and_diet_plan_while_admin_keeps_history(self):
		trainer_user = get_user_model().objects.create_user(
			username="history-trainer",
			email="history@trainer.test",
			password="test-password",
			role="trainer",
		)
		trainer = Trainer.objects.create(
			user=trainer_user,
			specialization="Strength training",
			experience=5,
			qualification="Certified trainer",
			salary=30000,
		)
		self.member.assigned_trainer = trainer
		self.member.save(update_fields=["assigned_trainer"])
		latest_diet = DietPlan.objects.create(
			member=self.member,
			name="Latest Cut Plan",
			goal="weight_loss",
			calories_target=1900,
		)
		older_workout = WorkoutPlan.objects.create(
			member=self.member,
			trainer=trainer,
			title="Old Foundation Split",
		)
		latest_workout = WorkoutPlan.objects.create(
			member=self.member,
			trainer=trainer,
			title="Current Hypertrophy Split",
		)

		self.client.force_authenticate(user=self.member_user)
		diet_res = self.client.get(reverse("diet-plans-list"))
		workout_res = self.client.get(reverse("workouts-list"))
		old_diet_detail = self.client.get(reverse("diet-plans-detail", kwargs={"pk": self.plan.id}))
		old_workout_detail = self.client.get(reverse("workouts-detail", kwargs={"pk": older_workout.id}))

		self.assertEqual(diet_res.status_code, 200)
		self.assertEqual(diet_res.data["count"], 1)
		self.assertEqual(diet_res.data["results"][0]["id"], latest_diet.id)
		self.assertEqual(workout_res.status_code, 200)
		self.assertEqual(workout_res.data["count"], 1)
		self.assertEqual(workout_res.data["results"][0]["id"], latest_workout.id)
		self.assertEqual(old_diet_detail.status_code, 404)
		self.assertEqual(old_workout_detail.status_code, 404)

		self.client.force_authenticate(user=trainer_user)
		trainer_diet_res = self.client.get(reverse("diet-plans-list"))
		trainer_workout_res = self.client.get(reverse("workouts-list"))
		self.assertEqual(trainer_diet_res.data["count"], 2)
		self.assertEqual(trainer_workout_res.data["count"], 2)

		self.client.force_authenticate(user=self.admin_user)
		admin_diet_res = self.client.get(reverse("diet-plans-list"))
		admin_workout_res = self.client.get(reverse("workouts-list"))
		self.assertEqual(admin_diet_res.data["count"], 2)
		self.assertEqual(admin_workout_res.data["count"], 2)


class TrainerAPITests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.admin_user = get_user_model().objects.create_user(
			username="trainer-admin",
			password="test-password",
			role="admin",
		)
		self.member_user = get_user_model().objects.create_user(
			username="trainer-member",
			password="test-password",
			role="member",
		)
		self.trainer_user = get_user_model().objects.create_user(
			username="existing-trainer",
			password="test-password",
			role="trainer",
		)
		self.new_trainer_user = get_user_model().objects.create_user(
			username="new-trainer",
			password="test-password",
			role="trainer",
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="Strength training",
			experience=5,
			qualification="Certified trainer",
			salary=30000,
		)

	def test_authenticated_user_can_list_and_retrieve_trainers(self):
		self.client.force_authenticate(user=self.member_user)

		list_response = self.client.get(reverse("trainer-list"))
		detail_response = self.client.get(
			reverse("trainer-detail", kwargs={"pk": self.trainer.id})
		)

		self.assertEqual(list_response.status_code, 200)
		self.assertEqual(detail_response.status_code, 200)
		self.assertEqual(detail_response.data["specialization"], "Strength training")

	def test_admin_can_create_update_and_delete_trainer(self):
		self.client.force_authenticate(user=self.admin_user)
		create_response = self.client.post(
			reverse("trainer-list"),
			{
				"user": self.new_trainer_user.id,
				"specialization": "Mobility",
				"experience": 3,
				"qualification": "Coach",
				"salary": "25000",
			},
		)

		self.assertEqual(create_response.status_code, 201)

		update_response = self.client.patch(
			reverse("trainer-detail", kwargs={"pk": self.trainer.id}),
			{"specialization": "Mobility"},
		)
		delete_response = self.client.delete(
			reverse("trainer-detail", kwargs={"pk": self.trainer.id})
		)

		self.assertEqual(update_response.status_code, 200)
		self.assertEqual(delete_response.status_code, 204)

	def test_admin_can_create_trainer_in_one_step_without_existing_user_id(self):
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			reverse("trainer-list"),
			{
				"username": "quick-trainer",
				"email": "quick@fitsphere.local",
				"phone": "9876543210",
				"password": "StrongPassword123",
				"specialization": "Strength & Conditioning",
				"experience": 4,
				"qualification": "ACE",
				"salary": "32000",
			},
		)

		self.assertEqual(response.status_code, 201)
		self.assertEqual(response.data["username"], "quick-trainer")
		self.assertEqual(response.data["phone"], "9876543210")
		self.assertEqual(get_user_model().objects.get(username="quick-trainer").role, "trainer")

	def test_non_admin_cannot_mutate_trainers(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.patch(
			reverse("trainer-detail", kwargs={"pk": self.trainer.id}),
			{"specialization": "Blocked"},
		)

		self.assertEqual(response.status_code, 403)

	def test_unauthenticated_user_cannot_list_trainers(self):
		response = self.client.get(reverse("trainer-list"))

		self.assertEqual(response.status_code, 401)


class MembershipAPITests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.admin_user = get_user_model().objects.create_user(
			username="membership-admin",
			password="test-password",
			role="admin",
		)
		self.member_user = get_user_model().objects.create_user(
			username="membership-member",
			password="test-password",
			role="member",
		)
		self.member = Member.objects.create(user=self.member_user)
		self.plan = MembershipPlan.objects.create(
			name="Quarterly",
			price="1500.00",
			duration_months=3,
			description="Quarterly access",
		)

	def test_admin_can_create_list_retrieve_update_and_delete_plan(self):
		self.client.force_authenticate(user=self.admin_user)
		create_response = self.client.post(
			reverse("plans-list"),
			{
				"name": "Annual",
				"tier": "platinum",
				"price": "5000.00",
				"duration_months": 12,
				"description": "Annual access",
				"benefits": ["24/7 VIP access", "1-on-1 personal coaching"],
			},
			format="json",
		)

		self.assertEqual(create_response.status_code, 201)
		self.assertEqual(create_response.data["tier"], "platinum")
		self.assertEqual(len(create_response.data["benefits"]), 2)
		plan_id = create_response.data["id"]
		self.assertEqual(self.client.get(reverse("plans-list")).status_code, 200)
		self.assertEqual(
			self.client.get(reverse("plans-detail", kwargs={"pk": plan_id})).status_code,
			200,
		)
		self.assertEqual(
			self.client.patch(
				reverse("plans-detail", kwargs={"pk": plan_id}),
				{"price": "5500.00"},
			).status_code,
			200,
		)
		self.assertEqual(
			self.client.delete(reverse("plans-detail", kwargs={"pk": plan_id})).status_code,
			204,
		)

	def test_non_admin_cannot_mutate_plans(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("plans-list"),
			{"name": "Blocked", "price": "1000", "duration_months": 1},
		)

		self.assertEqual(response.status_code, 403)

	def test_member_can_create_enrollment_and_end_date_is_calculated(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("enrollments-list"),
			{"member": self.member.id, "plan": self.plan.id, "start_date": "2026-09-12"},
		)

		self.assertEqual(response.status_code, 201)
		self.assertEqual(response.data["end_date"], "2026-12-12")

	def test_invalid_member_or_plan_returns_validation_error(self):
		self.client.force_authenticate(user=self.member_user)

		invalid_member = self.client.post(
			reverse("enrollments-list"),
			{"member": 99999, "plan": self.plan.id, "start_date": "2026-09-12"},
		)
		invalid_plan = self.client.post(
			reverse("enrollments-list"),
			{"member": self.member.id, "plan": 99999, "start_date": "2026-09-12"},
		)

		self.assertEqual(invalid_member.status_code, 400)
		self.assertEqual(invalid_plan.status_code, 400)

	def test_unauthenticated_user_cannot_access_membership_apis(self):
		self.assertEqual(self.client.get(reverse("plans-list")).status_code, 401)
		self.assertEqual(self.client.get(reverse("enrollments-list")).status_code, 401)

	def test_admin_can_create_member_in_one_step_without_existing_user_id(self):
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			reverse("members-list"),
			{
				"username": "quick-member",
				"email": "quickmember@fitsphere.local",
				"password": "StrongPassword123",
				"phone": "9998887776",
				"age": 25,
				"gender": "male",
				"height": 176,
				"weight": 74,
				"goal": "muscle_gain",
				"activity_level": "moderate",
				"fitness_level": "intermediate",
				"diet_preference": "non_vegetarian",
			},
		)

		self.assertEqual(response.status_code, 201)
		self.assertEqual(response.data["username"], "quick-member")
		self.assertEqual(get_user_model().objects.get(username="quick-member").role, "member")


class PaymentAPITests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.admin_user = get_user_model().objects.create_user(
			username="payment-admin",
			password="test-password",
			role="admin",
		)
		self.member_user = get_user_model().objects.create_user(
			username="payment-member",
			password="test-password",
			role="member",
		)
		self.member = Member.objects.create(user=self.member_user)
		self.plan = MembershipPlan.objects.create(
			name="Payment Plan",
			price="1000.00",
			duration_months=3,
		)
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date="2026-09-12",
			end_date="2026-12-12",
			discount_amount="100.00",
			gst_rate="18.00",
			status="pending_payment",
		)

	def test_member_cannot_mark_own_payment_paid_and_gst_due_is_calculated(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("payments-list"),
			{
				"enrollment": self.enrollment.id,
				"payment_method": "upi",
				"status": "paid",
			},
		)

		self.assertEqual(response.status_code, 201)
		self.assertEqual(response.data["status"], "pending")
		# (1000 - 100) * 1.18 = 1062.00
		self.assertEqual(response.data["amount"], "1062.00")
		self.enrollment.refresh_from_db()
		self.assertEqual(self.enrollment.status, "pending_payment")

	def test_partial_payments_admin_mark_paid_and_receipt_activate_enrollment(self):
		self.client.force_authenticate(user=self.admin_user)

		first = self.client.post(
			reverse("payments-list"),
			{
				"enrollment": self.enrollment.id,
				"amount": "500.00",
				"payment_method": "cash",
				"status": "pending",
			},
		)
		self.assertEqual(first.status_code, 201)
		mark_first = self.client.post(f"/api/accounts/payments/{first.data['id']}/mark-paid/")
		self.assertEqual(mark_first.status_code, 200)
		self.assertEqual(mark_first.data["status"], "paid")
		self.assertTrue(mark_first.data["receipt_number"].startswith("FS-"))
		self.enrollment.refresh_from_db()
		self.assertEqual(self.enrollment.status, "pending_payment")
		self.assertEqual(self.enrollment.due_amount, Decimal("562.00"))

		second = self.client.post(
			reverse("payments-list"),
			{
				"enrollment": self.enrollment.id,
				"amount": "562.00",
				"payment_method": "upi",
				"status": "paid",
			},
		)
		self.assertEqual(second.status_code, 201)
		self.enrollment.refresh_from_db()
		self.assertEqual(self.enrollment.status, "active")
		self.assertEqual(self.enrollment.due_amount, Decimal("0.00"))

		receipt_res = self.client.get(f"/api/accounts/payments/{second.data['id']}/receipt/")
		self.assertEqual(receipt_res.status_code, 200)
		self.assertEqual(receipt_res.data["due_remaining"], Decimal("0.00"))

	def test_payment_list_and_retrieve_require_authentication(self):
		payment = Payment.objects.create(
			enrollment=self.enrollment,
			amount=self.enrollment.total_amount,
			payment_method="cash",
			status="pending",
		)

		self.assertEqual(self.client.get(reverse("payments-list")).status_code, 401)
		self.client.force_authenticate(user=self.member_user)
		self.assertEqual(self.client.get(reverse("payments-list")).status_code, 200)
		self.assertEqual(
			self.client.get(reverse("payments-detail", kwargs={"pk": payment.id})).status_code,
			200,
		)

	def test_invalid_enrollment_returns_validation_error(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("payments-list"),
			{"enrollment": 99999, "payment_method": "card", "status": "paid"},
		)

		self.assertEqual(response.status_code, 400)

	def test_payment_methods_and_statuses_are_validated(self):
		self.client.force_authenticate(user=self.member_user)

		response = self.client.post(
			reverse("payments-list"),
			{"enrollment": self.enrollment.id, "payment_method": "bitcoin", "status": "paid"},
		)

		self.assertEqual(response.status_code, 400)


class AttendanceAPITests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.admin_user = get_user_model().objects.create_user(
			username="attendance-admin",
			password="test-password",
			role="admin",
		)
		self.user = get_user_model().objects.create_user(
			username="attendance-member",
			password="test-password",
			role="member",
		)
		self.member = Member.objects.create(user=self.user)
		self.plan = MembershipPlan.objects.create(
			name="Monthly",
			price="1000.00",
			duration_months=1,
		)
		today = timezone.localdate()
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date=today - timedelta(days=1),
			end_date=today + timedelta(days=29),
			status="active",
		)

	def test_authenticated_user_can_mark_attendance(self):
		self.client.force_authenticate(user=self.user)

		response = self.client.post(
			reverse("attendance-list"),
			{
				"member": self.member.id,
				"check_in": "09:00:00",
				"status": "present",
			},
		)

		self.assertEqual(response.status_code, 201)
		self.assertEqual(response.data["member"], self.member.id)
		self.assertEqual(response.data["check_in"], "09:00:00")
		self.assertIsNotNone(response.data["date"])

	def test_member_without_active_membership_cannot_check_in(self):
		self.enrollment.status = "expired"
		self.enrollment.save(update_fields=["status"])
		self.client.force_authenticate(user=self.user)

		response = self.client.post(
			reverse("attendance-list"),
			{
				"member": self.member.id,
				"check_in": "09:00:00",
				"status": "present",
			},
		)
		self.assertEqual(response.status_code, 400)

	def test_attendance_can_be_listed_and_retrieved(self):
		attendance = Attendance.objects.create(
			member=self.member,
			check_in="09:00:00",
			check_out="17:00:00",
			status="present",
		)
		self.client.force_authenticate(user=self.user)

		list_response = self.client.get(reverse("attendance-list"))
		detail_response = self.client.get(
			reverse("attendance-detail", kwargs={"pk": attendance.id})
		)

		self.assertEqual(list_response.status_code, 200)
		self.assertEqual(detail_response.status_code, 200)
		self.assertEqual(detail_response.data["check_out"], "17:00:00")

	def test_member_checkout_validated_and_checkin_immutable_and_admin_deletes(self):
		attendance = Attendance.objects.create(
			member=self.member,
			check_in="09:00:00",
			status="present",
		)
		self.client.force_authenticate(user=self.user)

		bad_checkout = self.client.patch(
			reverse("attendance-detail", kwargs={"pk": attendance.id}),
			{"check_out": "08:30:00"},
		)
		self.assertEqual(bad_checkout.status_code, 400)

		bad_checkin = self.client.patch(
			reverse("attendance-detail", kwargs={"pk": attendance.id}),
			{"check_in": "07:00:00"},
		)
		self.assertEqual(bad_checkin.status_code, 400)

		update_response = self.client.patch(
			reverse("attendance-detail", kwargs={"pk": attendance.id}),
			{"check_out": "17:00:00"},
		)
		self.assertEqual(update_response.status_code, 200)

		member_delete = self.client.delete(
			reverse("attendance-detail", kwargs={"pk": attendance.id})
		)
		self.assertEqual(member_delete.status_code, 403)

		self.client.force_authenticate(user=self.admin_user)
		admin_delete = self.client.delete(
			reverse("attendance-detail", kwargs={"pk": attendance.id})
		)
		self.assertEqual(admin_delete.status_code, 204)

	def test_invalid_member_returns_validation_error(self):
		self.client.force_authenticate(user=self.user)

		response = self.client.post(
			reverse("attendance-list"),
			{"member": 99999, "check_in": "09:00:00", "status": "present"},
		)

		self.assertEqual(response.status_code, 400)

	def test_unauthenticated_user_cannot_access_attendance(self):
		self.assertEqual(self.client.get(reverse("attendance-list")).status_code, 401)


class CorsLoginTests(TestCase):
	def setUp(self):
		self.user = get_user_model().objects.create_user(
			username="cors-member",
			password="test-password",
			role="member",
		)

	def test_login_preflight_allows_only_frontend_origin(self):
		response = self.client.options(
			reverse("login"),
			HTTP_ORIGIN="http://localhost:5173",
			HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
			HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type",
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(
			response["Access-Control-Allow-Origin"],
			"http://localhost:5173",
		)

	def test_login_response_allows_frontend_origin_and_returns_jwt(self):
		response = self.client.post(
			reverse("login"),
			{"username": "cors-member", "password": "test-password"},
			HTTP_ORIGIN="http://localhost:5173",
			content_type="application/json",
		)

		self.assertEqual(response.status_code, 200)
		self.assertEqual(
			response["Access-Control-Allow-Origin"],
			"http://localhost:5173",
		)
		self.assertIn("access", response.json())

	def test_other_origins_are_not_allowed(self):
		response = self.client.options(
			reverse("login"),
			HTTP_ORIGIN="http://localhost:5174",
			HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
		)

		self.assertNotIn("Access-Control-Allow-Origin", response)


class AIRecommendationTests(TestCase):
	def setUp(self):
		member_user = get_user_model().objects.create_user(
			username="ai-member",
			password="test-password",
		)
		trainer_user = get_user_model().objects.create_user(
			username="ai-trainer",
			password="test-password",
			role="trainer",
		)
		self.member = Member.objects.create(
			user=member_user,
			age=30,
			height=180,
			weight=80,
			gender="male",
			goal="weight_loss",
			activity_level="moderate",
			fitness_level="intermediate",
			diet_preference="vegetarian",
			dietary_restrictions="",
		)
		self.trainer = Trainer.objects.create(
			user=trainer_user,
			specialization="Strength training",
			experience=5,
			qualification="Certified trainer",
			salary=30000,
		)
		self.member.assigned_trainer = self.trainer
		self.member.save(update_fields=["assigned_trainer"])

	@staticmethod
	def diet_payload(food="Oats with banana"):
		return {
			"type": "diet",
			"goal": "weight_loss",
			"calories_target": 2100,
			"meals": [
				{"meal_type": "breakfast", "food": food, "quantity": "1 serving", "notes": ""},
				{"meal_type": "lunch", "food": "Rice and dal", "quantity": "1 plate", "notes": ""},
			],
		}

	@staticmethod
	def workout_payload():
		return {
			"type": "workout",
			"goal": "weight_loss",
			"weekly_days": 3,
			"exercises": [
				{"day": 1, "name": "Bodyweight squat", "sets": 3, "reps": 12, "rest_seconds": 60, "notes": "Controlled form"},
			],
		}

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_successful_ai_diet_recommendation_is_saved(self, generate_json):
		generate_json.return_value = self.diet_payload()

		plan, source = recommend_diet_with_ai(self.member)

		self.assertEqual(source, "ollama")
		self.assertEqual(plan.calories_target, 2100)
		self.assertEqual(plan.meals.count(), 2)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_successful_ai_workout_recommendation_is_saved(self, generate_json):
		generate_json.return_value = self.workout_payload()

		plan, source = recommend_workout_with_ai(self.member)

		self.assertEqual(source, "ollama")
		self.assertEqual(plan.exercises.count(), 1)
		self.assertEqual(plan.exercises.first().sets, 3)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_invalid_json_uses_rule_based_diet_fallback(self, generate_json):
		generate_json.side_effect = OllamaResponseError("bad JSON")

		plan, source = recommend_diet_with_ai(self.member)

		self.assertEqual(source, "rule_based")
		self.assertEqual(plan.meals.count(), 5)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_invalid_schema_uses_rule_based_workout_fallback(self, generate_json):
		generate_json.return_value = {"type": "workout", "goal": "weight_loss", "weekly_days": 99, "exercises": []}

		plan, source = recommend_workout_with_ai(self.member)

		self.assertEqual(source, "rule_based")
		self.assertEqual(plan.exercises.count(), 20)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_unavailable_ollama_uses_rule_based_diet_fallback(self, generate_json):
		generate_json.side_effect = OllamaUnavailableError("offline")

		plan, source = recommend_diet_with_ai(self.member)

		self.assertEqual(source, "rule_based")
		self.assertIn("Rule-based", plan.description)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_timeout_uses_rule_based_workout_fallback(self, generate_json):
		generate_json.side_effect = OllamaUnavailableError("timeout")

		plan, source = recommend_workout_with_ai(self.member)

		self.assertEqual(source, "rule_based")
		self.assertEqual(plan.exercises.count(), 20)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_restricted_food_is_rejected_before_ai_write(self, generate_json):
		self.member.dietary_restrictions = "dairy"
		self.member.save(update_fields=["dietary_restrictions"])
		generate_json.return_value = self.diet_payload("Oats with milk")

		plan, source = recommend_diet_with_ai(self.member)

		self.assertEqual(source, "rule_based")
		self.assertEqual(DietPlan.objects.count(), 1)
		self.assertNotIn("milk", " ".join(plan.meals.values_list("food", flat=True)).lower())

	def test_safe_numeric_validation_rejects_invalid_ai_calories(self):
		with self.assertRaises(RecommendationValidationError):
			validate_diet_recommendation(
				{**self.diet_payload(), "calories_target": 99999},
				{"dietary_restrictions": []},
			)

	@override_settings(AI_RECOMMENDATIONS_ENABLED=True)
	@patch("accounts.services.ai_recommender.generate_json")
	def test_invalid_ai_response_does_not_write_partial_plan(self, generate_json):
		generate_json.return_value = {"type": "diet", "goal": "weight_loss", "calories_target": 2100, "meals": [{"food": "Missing meal type"}]}

		plan, source = recommend_diet_with_ai(self.member)

		self.assertEqual(source, "rule_based")
		self.assertEqual(DietPlan.objects.count(), 1)
		self.assertEqual(plan.name, "Weight Loss Diet Plan")

	@patch("accounts.services.ollama_client.urlopen", side_effect=TimeoutError)
	def test_ollama_timeout_is_converted_to_unavailable_error(self, urlopen):
		with self.assertRaises(OllamaUnavailableError):
			generate_json("test prompt")


class SecurityAndCoreLogicTests(TestCase):
	def setUp(self):
		self.client = APIClient()
		User = get_user_model()
		self.admin_user = User.objects.create_user(
			username="sec-admin",
			email="sec-admin@fitsphere.local",
			password="StrongPassword123!",
			role="admin",
		)
		self.trainer1_user = User.objects.create_user(
			username="sec-trainer1",
			email="trainer1@fitsphere.local",
			password="StrongPassword123!",
			role="trainer",
		)
		self.trainer2_user = User.objects.create_user(
			username="sec-trainer2",
			email="trainer2@fitsphere.local",
			password="StrongPassword123!",
			role="trainer",
		)
		self.member1_user = User.objects.create_user(
			username="sec-member1",
			email="member1@fitsphere.local",
			password="StrongPassword123!",
			role="member",
		)
		self.member2_user = User.objects.create_user(
			username="sec-member2",
			email="member2@fitsphere.local",
			password="StrongPassword123!",
			role="member",
		)
		self.trainer1 = Trainer.objects.create(
			user=self.trainer1_user,
			specialization="Strength",
			experience=4,
			qualification="ACE",
			salary="35000.00",
		)
		self.trainer2 = Trainer.objects.create(
			user=self.trainer2_user,
			specialization="Cardio",
			experience=3,
			qualification="NASM",
			salary="28000.00",
		)
		self.member1 = Member.objects.create(
			user=self.member1_user,
			height=175,
			weight=75,
			assigned_trainer=self.trainer1,
		)
		self.member2 = Member.objects.create(
			user=self.member2_user,
			height=170,
			weight=68,
			assigned_trainer=self.trainer2,
		)
		self.plan = MembershipPlan.objects.create(
			name="Gold",
			tier="gold",
			price="2000.00",
			duration_months=1,
		)

	def test_register_cannot_escalate_role_to_admin(self):
		blocked = self.client.post(
			reverse("register"),
			{
				"username": "attacker",
				"email": "attacker@fitsphere.local",
				"password": "StrongPassword123!",
				"role": "admin",
			},
		)
		self.assertEqual(blocked.status_code, 400)

		ok = self.client.post(
			reverse("register"),
			{
				"username": "cleanmember",
				"email": "cleanmember@fitsphere.local",
				"password": "StrongPassword123!",
			},
		)
		self.assertEqual(ok.status_code, 201)
		created_user = get_user_model().objects.get(username="cleanmember")
		self.assertEqual(created_user.role, "member")
		self.assertTrue(hasattr(created_user, "member_profile"))

	def test_jwt_lifetime_and_token_refresh(self):
		self.assertGreaterEqual(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"], timedelta(minutes=30))
		login_res = self.client.post(
			reverse("login"),
			{"username": "sec-member1", "password": "StrongPassword123!"},
		)
		self.assertEqual(login_res.status_code, 200)
		refresh_res = self.client.post(
			reverse("token-refresh"),
			{"refresh": login_res.data["refresh"]},
		)
		self.assertEqual(refresh_res.status_code, 200)
		self.assertIn("access", refresh_res.data)

	def test_trainer_salary_hidden_from_non_admins(self):
		self.client.force_authenticate(user=self.member1_user)
		res = self.client.get(reverse("trainer-list"))
		self.assertEqual(res.status_code, 200)
		self.assertNotIn("salary", res.data["results"][0])

		self.client.force_authenticate(user=self.admin_user)
		admin_res = self.client.get(reverse("trainer-list"))
		self.assertIn("salary", admin_res.data["results"][0])

	def test_exercise_scoping_and_trainer_ownership(self):
		wp1 = WorkoutPlan.objects.create(
			trainer=self.trainer1,
			member=self.member1,
			title="Plan 1",
			description="Member 1",
		)
		wp2 = WorkoutPlan.objects.create(
			trainer=self.trainer2,
			member=self.member2,
			title="Plan 2",
			description="Member 2",
		)
		ex1 = Exercise.objects.create(workout=wp1, name="Bench Press", sets=3, reps=10)
		ex2 = Exercise.objects.create(workout=wp2, name="Deadlift", sets=3, reps=8)

		self.client.force_authenticate(user=self.member1_user)
		member_res = self.client.get(reverse("exercises-list"))
		self.assertEqual([e["id"] for e in member_res.data["results"]], [ex1.id])

		self.client.force_authenticate(user=self.trainer1_user)
		trainer_res = self.client.get(reverse("exercises-list"))
		self.assertEqual([e["id"] for e in trainer_res.data["results"]], [ex1.id])

		cross_create = self.client.post(
			reverse("exercises-list"),
			{"workout": wp2.id, "name": "Hack", "sets": 3, "reps": 10},
		)
		self.assertEqual(cross_create.status_code, 403)
		cross_patch = self.client.patch(
			reverse("exercises-detail", kwargs={"pk": ex2.id}),
			{"name": "Tampered"},
		)
		self.assertEqual(cross_patch.status_code, 404)

	def test_soft_delete_member_preserves_financial_records(self):
		enrollment = MembershipEnrollment.objects.create(
			member=self.member1,
			plan=self.plan,
			start_date=timezone.localdate(),
			end_date=timezone.localdate() + timedelta(days=30),
			status="active",
		)
		payment = Payment.objects.create(
			enrollment=enrollment,
			amount=enrollment.total_amount,
			payment_method="card",
			status="paid",
		)

		self.client.force_authenticate(user=self.admin_user)
		del_res = self.client.delete(reverse("members-detail", kwargs={"pk": self.member1.id}))
		self.assertEqual(del_res.status_code, 204)

		self.member1.refresh_from_db()
		self.member1_user.refresh_from_db()
		self.assertFalse(self.member1.is_active)
		self.assertFalse(self.member1_user.is_active)
		self.assertTrue(Payment.objects.filter(id=payment.id).exists())

		with self.assertRaises(ProtectedError):
			self.member1.delete()

	def test_timezone_is_kolkata_and_localdate_between_midnight_and_530_ist(self):
		self.assertEqual(settings.TIME_ZONE, "Asia/Kolkata")
		ist = zoneinfo.ZoneInfo("Asia/Kolkata")
		ist_0230 = datetime(2026, 11, 29, 2, 30, tzinfo=ist)
		with patch("django.utils.timezone.now", return_value=ist_0230.astimezone(zoneinfo.ZoneInfo("UTC"))):
			self.assertEqual(str(timezone.localdate()), "2026-11-29")

	def test_overlapping_enrollments_blocked_renewal_and_expiry_work(self):
		today = timezone.localdate()
		self.client.force_authenticate(user=self.member1_user)
		first = self.client.post(
			reverse("enrollments-list"),
			{"member": self.member1.id, "plan": self.plan.id, "start_date": str(today)},
		)
		self.assertEqual(first.status_code, 201)
		self.assertEqual(first.data["status"], "pending_payment")

		overlap = self.client.post(
			reverse("enrollments-list"),
			{"member": self.member1.id, "plan": self.plan.id, "start_date": str(today)},
		)
		self.assertEqual(overlap.status_code, 400)

		renew = self.client.post(f"/api/accounts/enrollments/{first.data['id']}/renew/")
		self.assertEqual(renew.status_code, 201)
		self.assertEqual(renew.data["renewed_from"], first.data["id"])

		past = MembershipEnrollment.objects.create(
			member=self.member2,
			plan=self.plan,
			start_date=today - timedelta(days=40),
			end_date=today - timedelta(days=5),
			status="active",
		)
		call_command("expire_memberships")
		past.refresh_from_db()
		self.assertEqual(past.status, "expired")

	def test_trainer_assignment_scoping_and_progress_history(self):
		self.client.force_authenticate(user=self.trainer1_user)
		members_res = self.client.get(reverse("members-list"))
		self.assertEqual([m["id"] for m in members_res.data["results"]], [self.member1.id])

		blocked_workout = self.client.post(
			reverse("workouts-list"),
			{"member": self.member2.id, "title": "Unassigned", "description": "Denied"},
		)
		self.assertEqual(blocked_workout.status_code, 403)

		self.client.force_authenticate(user=self.member1_user)
		self.client.patch(reverse("me"), {"weight": "73.50"})
		p_res = self.client.post(
			reverse("progress-list"),
			{"member": self.member1.id, "weight": "72.00", "waist_cm": "80.00"},
			format="json",
		)
		self.assertEqual(p_res.status_code, 201)
		summary = self.client.get(reverse("progress-summary"))
		self.assertEqual(summary.status_code, 200)
		self.assertEqual(summary.data["current_weight"], "72.00")
		self.assertGreaterEqual(summary.data["count"], 1)
		self.assertIn("attendance", summary.data)
		self.assertIn("avg_weight", summary.data)

	def test_progress_edit_delete_syncs_member_weight_and_supports_days_filter(self):
		self.client.force_authenticate(user=self.member1_user)
		today = timezone.localdate()
		ProgressLog.objects.create(
			member=self.member1,
			recorded_at=today - timedelta(days=60),
			weight=Decimal("78.00"),
			waist_cm=Decimal("86.00"),
		)
		mid_res = self.client.post(
			reverse("progress-list"),
			{
				"member": self.member1.id,
				"recorded_at": (today - timedelta(days=5)).isoformat(),
				"weight": "75.00",
				"waist_cm": "83.00",
			},
			format="json",
		)
		latest_res = self.client.post(
			reverse("progress-list"),
			{
				"member": self.member1.id,
				"recorded_at": today.isoformat(),
				"weight": "74.00",
				"waist_cm": "82.00",
			},
			format="json",
		)
		self.assertEqual(mid_res.status_code, 201)
		self.assertEqual(latest_res.status_code, 201)
		Attendance.objects.create(
			member=self.member1,
			date=today - timedelta(days=1),
			check_in="09:00:00",
			status="present",
		)
		Attendance.objects.create(
			member=self.member1,
			date=today,
			check_in="09:00:00",
			status="present",
		)

		patch_res = self.client.patch(
			reverse("progress-detail", kwargs={"pk": latest_res.data["id"]}),
			{"weight": "73.20"},
			format="json",
		)
		self.assertEqual(patch_res.status_code, 200)
		self.member1.refresh_from_db()
		self.assertEqual(self.member1.weight, Decimal("73.20"))

		filtered = self.client.get(reverse("progress-summary"), {"days": 30})
		self.assertEqual(filtered.status_code, 200)
		self.assertEqual(filtered.data["count"], 2)
		self.assertEqual(filtered.data["total_entries"], 3)
		self.assertEqual(filtered.data["weight_change"], "-1.80")
		self.assertEqual(filtered.data["waist_change"], "-1.00")
		self.assertEqual(filtered.data["attendance"]["current_streak"], 2)
		self.assertEqual(filtered.data["attendance"]["total_present"], 2)

		del_res = self.client.delete(reverse("progress-detail", kwargs={"pk": latest_res.data["id"]}))
		self.assertEqual(del_res.status_code, 204)
		self.member1.refresh_from_db()
		self.assertEqual(self.member1.weight, Decimal("75.00"))

	def test_password_change_and_reset_flow(self):
		self.client.force_authenticate(user=self.member1_user)
		change_res = self.client.post(
			reverse("change-password"),
			{"old_password": "StrongPassword123!", "new_password": "EvenStrongerPassword456!"},
		)
		self.assertEqual(change_res.status_code, 200)

		self.client.force_authenticate(user=None)
		req_res = self.client.post(
			reverse("password-reset"),
			{"email": "member1@fitsphere.local"},
		)
		self.assertEqual(req_res.status_code, 200)
		self.assertEqual(len(mail.outbox), 1)
		body = mail.outbox[0].body
		uid = body.split("uid=")[1].split(" and ")[0].strip()
		token = body.split("token=")[1].split(" to ")[0].strip()

		confirm_res = self.client.post(
			reverse("password-reset-confirm"),
			{"uid": uid, "token": token, "new_password": "ResetPassword789!"},
		)
		self.assertEqual(confirm_res.status_code, 200)

		login_res = self.client.post(
			reverse("login"),
			{"username": "sec-member1", "password": "ResetPassword789!"},
		)
		self.assertEqual(login_res.status_code, 200)


class QRCheckInTests(TestCase):
	def setUp(self):
		User = get_user_model()
		self.client = APIClient()
		self.admin_user = User.objects.create_user(
			username="qr-admin", password="StrongPassword123!", role="admin"
		)
		self.trainer_user = User.objects.create_user(
			username="qr-trainer", password="StrongPassword123!", role="trainer"
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="Strength",
			qualification="CSCS",
			experience=3,
			salary="30000.00",
		)
		self.m1_user = User.objects.create_user(
			username="qr-member1", password="StrongPassword123!", role="member"
		)
		self.m2_user = User.objects.create_user(
			username="qr-member2", password="StrongPassword123!", role="member"
		)
		self.member1 = Member.objects.create(user=self.m1_user)
		self.member2 = Member.objects.create(user=self.m2_user)
		self.plan = MembershipPlan.objects.create(
			name="Gold QR", tier="gold", price="3000.00", duration_months=1, active=True
		)
		self.enrollment1 = MembershipEnrollment.objects.create(
			member=self.member1,
			plan=self.plan,
			start_date=timezone.localdate(),
			end_date=timezone.localdate() + timedelta(days=30),
			status="active",
		)

	def test_members_have_unique_qr_and_can_regenerate(self):
		self.assertNotEqual(self.member1.qr_token, self.member2.qr_token)
		old_token = self.member1.qr_token

		self.client.force_authenticate(user=self.m1_user)
		me_res = self.client.get(reverse("me"))
		self.assertEqual(me_res.data["member"]["qr_payload"], f"FITSPHERE-MEMBER:{old_token}")

		other_res = self.client.post(f"/api/accounts/members/{self.member2.id}/regenerate-qr/")
		self.assertIn(other_res.status_code, (403, 404))

		regen_res = self.client.post(f"/api/accounts/members/{self.member1.id}/regenerate-qr/")
		self.assertEqual(regen_res.status_code, 200)
		self.member1.refresh_from_db()
		self.assertNotEqual(self.member1.qr_token, old_token)

	def test_shared_kiosk_qr_scan_entry_cooldown_and_exit_flow(self):
		# Member role cannot operate gym scanner
		self.client.force_authenticate(user=self.m1_user)
		blocked = self.client.post(
			"/api/accounts/attendance/qr-scan/",
			{"qr_code": f"FITSPHERE-MEMBER:{self.member1.qr_token}"},
			format="json",
		)
		self.assertEqual(blocked.status_code, 403)

		# Inactive membership (member2) is blocked at scanner
		self.client.force_authenticate(user=self.trainer_user)
		no_plan = self.client.post(
			"/api/accounts/attendance/qr-scan/",
			{"qr_code": str(self.member2.qr_token)},
			format="json",
		)
		self.assertEqual(no_plan.status_code, 400)

		# Entry scan checks member1 in
		ist = zoneinfo.ZoneInfo("Asia/Kolkata")
		today = timezone.localdate()
		enter_dt = datetime(today.year, today.month, today.day, 7, 15, 0, tzinfo=ist)
		with patch("django.utils.timezone.now", return_value=enter_dt.astimezone(zoneinfo.ZoneInfo("UTC"))):
			entry_res = self.client.post(
				"/api/accounts/attendance/qr-scan/",
				{"qr_code": f"FITSPHERE-MEMBER:{self.member1.qr_token}"},
				format="json",
			)
		self.assertEqual(entry_res.status_code, 201)
		self.assertEqual(entry_res.data["action"], "check_in")
		self.assertEqual(entry_res.data["attendance"]["status"], "present")
		self.assertEqual(entry_res.data["attendance"]["check_in"], "07:15:00")

		# Rapid re-scan within 60 seconds returns cooldown instead of instant check-out
		fast_rescan_dt = datetime(today.year, today.month, today.day, 7, 15, 20, tzinfo=ist)
		with patch("django.utils.timezone.now", return_value=fast_rescan_dt.astimezone(zoneinfo.ZoneInfo("UTC"))):
			cool_res = self.client.post(
				"/api/accounts/attendance/qr-scan/",
				{"qr_code": f"FITSPHERE-MEMBER:{self.member1.qr_token}"},
				format="json",
			)
		self.assertEqual(cool_res.status_code, 200)
		self.assertEqual(cool_res.data["action"], "cooldown")
		att = Attendance.objects.get(member=self.member1, date=enter_dt.date())
		self.assertIsNone(att.check_out)

		# Exit scan after workout checks member1 out
		exit_dt = datetime(today.year, today.month, today.day, 8, 45, 0, tzinfo=ist)
		with patch("django.utils.timezone.now", return_value=exit_dt.astimezone(zoneinfo.ZoneInfo("UTC"))):
			exit_res = self.client.post(
				"/api/accounts/attendance/qr-scan/",
				{"qr_code": f"FITSPHERE-MEMBER:{self.member1.qr_token}"},
				format="json",
			)
		self.assertEqual(exit_res.status_code, 200)
		self.assertEqual(exit_res.data["action"], "check_out")
		self.assertEqual(exit_res.data["attendance"]["check_out"], "08:45:00")

		# Scanning a third time same day tells desk session is already complete
		third_dt = datetime(today.year, today.month, today.day, 9, 0, 0, tzinfo=ist)
		with patch("django.utils.timezone.now", return_value=third_dt.astimezone(zoneinfo.ZoneInfo("UTC"))):
			third_res = self.client.post(
				"/api/accounts/attendance/qr-scan/",
				{"qr_code": f"FITSPHERE-MEMBER:{self.member1.qr_token}"},
				format="json",
			)
		self.assertEqual(third_res.status_code, 400)


class NotificationAndAnnouncementTests(TestCase):
	def setUp(self):
		User = get_user_model()
		self.client = APIClient()
		self.admin_user = User.objects.create_user(
			username="notif-admin", password="StrongPassword123!", role="admin"
		)
		self.trainer_user = User.objects.create_user(
			username="notif-trainer", password="StrongPassword123!", role="trainer"
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="Mobility",
			qualification="ACE",
			experience=2,
			salary="25000.00",
		)
		self.member_user = User.objects.create_user(
			username="notif-member", password="StrongPassword123!", role="member"
		)
		self.member = Member.objects.create(user=self.member_user)
		self.plan = MembershipPlan.objects.create(
			name="Platinum Notify", tier="platinum", price="5000.00", duration_months=1, active=True
		)

	def test_admin_broadcast_announcement_scoped_by_audience(self):
		self.client.force_authenticate(user=self.member_user)
		forbidden = self.client.post(
			"/api/accounts/announcements/",
			{"title": "Illegal", "message": "Members cannot broadcast", "audience": "all"},
			format="json",
		)
		self.assertEqual(forbidden.status_code, 403)

		self.client.force_authenticate(user=self.admin_user)
		ann_res = self.client.post(
			"/api/accounts/announcements/",
			{"title": "Sunday Bootcamp", "message": "7 AM open turf session!", "audience": "members"},
			format="json",
		)
		self.assertEqual(ann_res.status_code, 201)

		self.client.force_authenticate(user=self.member_user)
		m_count = self.client.get("/api/accounts/notifications/unread-count/")
		self.assertEqual(m_count.data["unread_count"], 1)
		m_ann = self.client.get("/api/accounts/announcements/")
		self.assertEqual(len(m_ann.data["results"]), 1)

		self.client.force_authenticate(user=self.trainer_user)
		t_count = self.client.get("/api/accounts/notifications/unread-count/")
		self.assertEqual(t_count.data["unread_count"], 0)
		t_ann = self.client.get("/api/accounts/announcements/")
		self.assertEqual(len(t_ann.data["results"]), 0)

	def test_expiry_reminders_are_idempotent_and_event_hooks_fire(self):
		today = timezone.localdate()
		MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date=today - timedelta(days=25),
			end_date=today + timedelta(days=5),
			status="active",
		)

		call_command("expire_memberships")
		call_command("expire_memberships")

		self.client.force_authenticate(user=self.member_user)
		list_res = self.client.get("/api/accounts/notifications/")
		self.assertEqual(list_res.status_code, 200)
		reminders = [n for n in list_res.data["results"] if n["category"] == "expiry_reminder"]
		self.assertEqual(len(reminders), 1)
		self.assertIn("Expires in 5 Days", reminders[0]["title"])

		# Trainer assignment fires notification
		self.client.force_authenticate(user=self.admin_user)
		self.client.post(
			f"/api/accounts/members/{self.member.id}/assign-trainer/",
			{"trainer_id": self.trainer.id},
			format="json",
		)

		self.client.force_authenticate(user=self.member_user)
		self.assertEqual(self.client.get("/api/accounts/notifications/unread-count/").data["unread_count"], 2)
		self.client.post("/api/accounts/notifications/mark-all-read/")
		self.assertEqual(self.client.get("/api/accounts/notifications/unread-count/").data["unread_count"], 0)


class SessionBookingAndCoachChatTests(TestCase):
	def setUp(self):
		User = get_user_model()
		self.client = APIClient()
		self.admin_user = User.objects.create_user(
			username="bk-admin", password="StrongPassword123!", role="admin"
		)
		self.trainer_user = User.objects.create_user(
			username="bk-trainer", password="StrongPassword123!", role="trainer"
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="HIIT & Conditioning",
			qualification="CSCS",
			experience=4,
			salary="35000.00",
		)
		self.m1_user = User.objects.create_user(
			username="bk-member1", password="StrongPassword123!", role="member"
		)
		self.m2_user = User.objects.create_user(
			username="bk-member2", password="StrongPassword123!", role="member"
		)
		self.member1 = Member.objects.create(user=self.m1_user, assigned_trainer=self.trainer)
		self.member2 = Member.objects.create(user=self.m2_user)
		self.plan = MembershipPlan.objects.create(
			name="Gold Booking", tier="gold", price="3000.00", duration_months=1, active=True
		)
		today = timezone.localdate()
		MembershipEnrollment.objects.create(
			member=self.member1,
			plan=self.plan,
			start_date=today - timedelta(days=2),
			end_date=today + timedelta(days=28),
			status="active",
		)

	def test_class_booking_capacity_membership_guard_and_cancellation(self):
		tomorrow = str(timezone.localdate() + timedelta(days=1))
		self.client.force_authenticate(user=self.trainer_user)
		sess_res = self.client.post(
			"/api/accounts/sessions/",
			{
				"title": "Morning HIIT Blast",
				"session_type": "group_class",
				"category": "hiit",
				"date": tomorrow,
				"start_time": "07:00",
				"end_time": "08:00",
				"capacity": 1,
				"location": "Studio A",
			},
			format="json",
		)
		self.assertEqual(sess_res.status_code, 201)
		session_id = sess_res.data["id"]

		# Member without active membership cannot book
		self.client.force_authenticate(user=self.m2_user)
		blocked = self.client.post(f"/api/accounts/sessions/{session_id}/book/")
		self.assertEqual(blocked.status_code, 400)

		# Active member books 1/1 seat
		self.client.force_authenticate(user=self.m1_user)
		book_res = self.client.post(f"/api/accounts/sessions/{session_id}/book/")
		self.assertEqual(book_res.status_code, 201)
		self.assertEqual(book_res.data["status"], "booked")

		# Second active member cannot exceed capacity=1
		MembershipEnrollment.objects.create(
			member=self.member2,
			plan=self.plan,
			start_date=timezone.localdate(),
			end_date=timezone.localdate() + timedelta(days=30),
			status="active",
		)
		full_res = self.client.force_authenticate(user=self.m2_user)
		full_res = self.client.post(f"/api/accounts/sessions/{session_id}/book/")
		self.assertEqual(full_res.status_code, 400)

		# Member1 cancels -> Member2 can book freed seat
		self.client.force_authenticate(user=self.m1_user)
		cancel_res = self.client.post(f"/api/accounts/sessions/{session_id}/cancel-booking/")
		self.assertEqual(cancel_res.status_code, 200)
		self.assertEqual(cancel_res.data["status"], "cancelled")

		self.client.force_authenticate(user=self.m2_user)
		rebook_res = self.client.post(f"/api/accounts/sessions/{session_id}/book/")
		self.assertEqual(rebook_res.status_code, 201)

	def test_direct_member_trainer_chat_and_thread_scoping(self):
		# Unassigned member2 cannot start chat
		self.client.force_authenticate(user=self.m2_user)
		unassigned = self.client.post(
			"/api/accounts/coach-messages/",
			{"body": "Hey coach?"},
			format="json",
		)
		self.assertEqual(unassigned.status_code, 400)

		# Assigned member1 sends message -> trainer sees unread thread & replies
		self.client.force_authenticate(user=self.m1_user)
		send1 = self.client.post(
			"/api/accounts/coach-messages/",
			{"body": "Can I swap squats for leg press today?"},
			format="json",
		)
		self.assertEqual(send1.status_code, 201)

		self.client.force_authenticate(user=self.trainer_user)
		threads = self.client.get("/api/accounts/coach-messages/threads/")
		self.assertEqual(threads.status_code, 200)
		self.assertEqual(len(threads.data), 1)
		self.assertEqual(threads.data[0]["unread_count"], 1)

		self.client.post(
			"/api/accounts/coach-messages/mark-thread-read/",
			{"member": self.member1.id},
			format="json",
		)
		reply = self.client.post(
			"/api/accounts/coach-messages/",
			{"member": self.member1.id, "body": "Yes, 4x12 controlled leg press works great."},
			format="json",
		)
		self.assertEqual(reply.status_code, 201)

		# Trainer cannot message unassigned member2
		forbidden_reply = self.client.post(
			"/api/accounts/coach-messages/",
			{"member": self.member2.id, "body": "Cross-client leak"},
			format="json",
		)
		self.assertEqual(forbidden_reply.status_code, 403)

		self.client.force_authenticate(user=self.m1_user)
		thread_msgs = self.client.get("/api/accounts/coach-messages/")
		self.assertEqual(len(thread_msgs.data["results"]), 2)


class RazorpayGatewayTests(TestCase):
	def setUp(self):
		User = get_user_model()
		self.client = APIClient()
		self.member_user = User.objects.create_user(
			username="rzp-member", password="StrongPassword123!", role="member"
		)
		self.member = Member.objects.create(user=self.member_user, phone="9876543210")
		self.plan = MembershipPlan.objects.create(
			name="Gold Gateway", tier="gold", price="2000.00", duration_months=1, active=True
		)
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date=timezone.localdate(),
			end_date=timezone.localdate() + timedelta(days=30),
			status="pending_payment",
		)

	@override_settings(RAZORPAY_KEY_ID="", RAZORPAY_KEY_SECRET="")
	def test_gateway_returns_503_when_keys_missing_and_never_exposes_secret(self):
		self.client.force_authenticate(user=self.member_user)
		cfg = self.client.get("/api/accounts/payments/gateway-config/")
		self.assertEqual(cfg.status_code, 200)
		self.assertFalse(cfg.data["enabled"])
		self.assertEqual(cfg.data["key_id"], "")

		order_res = self.client.post(
			"/api/accounts/payments/create-order/",
			{"enrollment": self.enrollment.id},
			format="json",
		)
		self.assertEqual(order_res.status_code, 503)

	@override_settings(
		RAZORPAY_KEY_ID="rzp_test_12345",
		RAZORPAY_KEY_SECRET="rzp_secret_abcde",
		RAZORPAY_WEBHOOK_SECRET="whsec_99999",
	)
	def test_create_verify_and_webhook_activate_enrollment(self):
		self.client.force_authenticate(user=self.member_user)
		cfg = self.client.get("/api/accounts/payments/gateway-config/")
		self.assertTrue(cfg.data["enabled"])
		self.assertEqual(cfg.data["key_id"], "rzp_test_12345")

		with patch(
			"accounts.views.create_razorpay_order",
			return_value={"id": "order_RzpTest001", "amount": 236000, "currency": "INR"},
		):
			order_res = self.client.post(
				"/api/accounts/payments/create-order/",
				{"enrollment": self.enrollment.id},
				format="json",
			)
		self.assertEqual(order_res.status_code, 201)
		self.assertEqual(order_res.data["order_id"], "order_RzpTest001")
		self.assertEqual(order_res.data["amount"], 236000)

		# Bad signature rejected
		bad_verify = self.client.post(
			"/api/accounts/payments/verify-order/",
			{
				"razorpay_order_id": "order_RzpTest001",
				"razorpay_payment_id": "pay_RzpTest999",
				"razorpay_signature": "tampered_sig",
			},
			format="json",
		)
		self.assertEqual(bad_verify.status_code, 400)
		self.enrollment.refresh_from_db()
		self.assertEqual(self.enrollment.status, "pending_payment")

		# Valid HMAC signature verifies & activates enrollment immediately
		valid_sig = hmac.new(
			b"rzp_secret_abcde",
			b"order_RzpTest001|pay_RzpTest999",
			hashlib.sha256,
		).hexdigest()
		ok_verify = self.client.post(
			"/api/accounts/payments/verify-order/",
			{
				"razorpay_order_id": "order_RzpTest001",
				"razorpay_payment_id": "pay_RzpTest999",
				"razorpay_signature": valid_sig,
			},
			format="json",
		)
		self.assertEqual(ok_verify.status_code, 200)
		self.assertEqual(ok_verify.data["status"], "paid")
		self.assertTrue(ok_verify.data["receipt_number"].startswith("FS-"))

		self.enrollment.refresh_from_db()
		self.assertEqual(self.enrollment.status, "active")

		# Signed webhook call succeeds idempotently
		self.client.force_authenticate(user=None)
		body_bytes = json.dumps({
			"event": "payment.captured",
			"payload": {"payment": {"entity": {"id": "pay_RzpTest999", "order_id": "order_RzpTest001"}}},
		}).encode("utf-8")
		wh_sig = hmac.new(b"whsec_99999", body_bytes, hashlib.sha256).hexdigest()
		wh_res = self.client.post(
			"/api/accounts/payments/webhook/",
			data=body_bytes,
			content_type="application/json",
			HTTP_X_RAZORPAY_SIGNATURE=wh_sig,
		)
		self.assertEqual(wh_res.status_code, 200)
		self.assertTrue(wh_res.data["received"])


class TemplatesAndReportsTests(TestCase):
	def setUp(self):
		User = get_user_model()
		self.client = APIClient()
		self.admin_user = User.objects.create_user(
			username="rep-admin", password="StrongPassword123!", role="admin"
		)
		self.trainer_user = User.objects.create_user(
			username="rep-trainer", password="StrongPassword123!", role="trainer"
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="Powerlifting",
			qualification="CSCS",
			experience=5,
			salary="40000.00",
		)
		self.member_user = User.objects.create_user(
			username="rep-member", password="StrongPassword123!", role="member"
		)
		self.member = Member.objects.create(user=self.member_user, assigned_trainer=self.trainer)
		self.plan = MembershipPlan.objects.create(
			name="Silver Report", tier="silver", price="1000.00", duration_months=1, active=True
		)
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date=timezone.localdate(),
			end_date=timezone.localdate() + timedelta(days=30),
			status="pending_payment",
		)
		Payment.objects.create(
			enrollment=self.enrollment,
			amount=self.enrollment.total_amount,
			payment_method="upi",
			status="paid",
		)

	def test_workout_and_diet_templates_clone_and_apply_to_member(self):
		self.client.force_authenticate(user=self.trainer_user)
		wt_res = self.client.post(
			"/api/accounts/workout-templates/",
			{
				"title": "Push Pull Legs Foundation",
				"goal": "muscle_gain",
				"fitness_level": "intermediate",
				"exercises": [
					{"name": "Incline Dumbbell Press", "sets": 4, "reps": 10, "rest_seconds": 90, "notes": "Day 1 (Monday - Push): Control eccentric"}
				],
			},
			format="json",
		)
		self.assertEqual(wt_res.status_code, 201)
		apply_wt = self.client.post(
			f"/api/accounts/workout-templates/{wt_res.data['id']}/apply/",
			{"member": self.member.id},
			format="json",
		)
		self.assertEqual(apply_wt.status_code, 201)
		self.assertEqual(len(apply_wt.data["exercises"]), 1)

		dt_res = self.client.post(
			"/api/accounts/diet-templates/",
			{
				"name": "Lean Protein Cut",
				"goal": "weight_loss",
				"calories_target": 1900,
				"meals": [{"meal_type": "breakfast", "food": "Egg Whites & Oats", "quantity": "200g", "notes": "High protein"}],
			},
			format="json",
		)
		self.assertEqual(dt_res.status_code, 201)
		apply_dt = self.client.post(
			f"/api/accounts/diet-templates/{dt_res.data['id']}/apply/",
			{"member": self.member.id},
			format="json",
		)
		self.assertEqual(apply_dt.status_code, 201)
		self.assertEqual(len(apply_dt.data["meals"]), 1)

	def test_admin_reports_summary_and_csv_export(self):
		self.client.force_authenticate(user=self.member_user)
		self.assertEqual(self.client.get("/api/accounts/reports/summary/").status_code, 403)

		self.client.force_authenticate(user=self.admin_user)
		current_month = timezone.localdate().strftime("%Y-%m")
		summary = self.client.get(f"/api/accounts/reports/summary/?month={current_month}")
		self.assertEqual(summary.status_code, 200)
		self.assertEqual(summary.data["revenue"]["total_collected"], "1180.00")
		self.assertEqual(summary.data["revenue"]["by_method"][0]["payment_method"], "upi")
		self.assertEqual(summary.data["memberships"]["active"], 1)
		self.assertTrue(len(summary.data["monthly_breakdown"]) >= 1)
		self.assertEqual(summary.data["monthly_breakdown"][0]["month"], current_month)

		bad_month = self.client.get("/api/accounts/reports/summary/?month=invalid")
		self.assertEqual(bad_month.status_code, 400)

		csv_res = self.client.get(f"/api/accounts/reports/export/?type=payments&month={current_month}")
		self.assertEqual(csv_res.status_code, 200)
		self.assertIn("text/csv", csv_res["Content-Type"])
		self.assertIn(b"rep-member", csv_res.content)

		monthly_csv = self.client.get("/api/accounts/reports/export/?type=monthly")
		self.assertEqual(monthly_csv.status_code, 200)
		self.assertIn(current_month.encode(), monthly_csv.content)


class AdaptiveAICoachTests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.trainer_user = get_user_model().objects.create_user(
			username="coach-trainer",
			password="StrongPassword123!",
			role="trainer",
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="Rehab & Strength",
			experience=5,
			qualification="CSCS",
			salary=35000,
		)
		self.other_trainer_user = get_user_model().objects.create_user(
			username="coach-other-trainer",
			password="StrongPassword123!",
			role="trainer",
		)
		Trainer.objects.create(
			user=self.other_trainer_user,
			specialization="Yoga",
			experience=2,
			qualification="RYT-200",
			salary=25000,
		)

		self.member_user = get_user_model().objects.create_user(
			username="coach-member",
			password="StrongPassword123!",
			role="member",
		)
		self.member = Member.objects.create(
			user=self.member_user,
			age=32,
			height=175,
			weight=86,
			gender="male",
			goal="weight_loss",
			activity_level="high",
			fitness_level="intermediate",
			diet_preference="vegetarian",
			assigned_trainer=self.trainer,
		)

	def test_health_screening_constrains_workout_and_diet_generators(self):
		self.client.force_authenticate(user=self.member_user)
		patch_res = self.client.patch(
			"/api/accounts/me/",
			{
				"injuries": "Left knee ACL recovery",
				"medical_conditions": "Type 2 diabetes, hypertension",
				"medications": "Metformin",
			},
			format="json",
		)
		self.assertEqual(patch_res.status_code, 200)
		self.assertIsNotNone(patch_res.data["member"]["health_screening_updated_at"])

		self.client.force_authenticate(user=self.trainer_user)
		w_res = self.client.post(f"/api/accounts/members/{self.member.id}/generate-workout/")
		self.assertEqual(w_res.status_code, 200)
		workout = WorkoutPlan.objects.get(pk=w_res.data["workout_plan_id"])
		names_lower = [ex.name.lower() for ex in workout.exercises.all()]
		self.assertFalse(any("squat" in n for n in names_lower))
		self.assertIn("Health screening applied", workout.description)

		d_res = self.client.post(f"/api/accounts/members/{self.member.id}/generate-diet/")
		self.assertEqual(d_res.status_code, 200)
		diet = DietPlan.objects.get(pk=d_res.data["diet_plan_id"])
		self.assertIn("Low-GI", diet.description)
		self.assertIn("Low-sodium", diet.description)

	def test_weekly_review_proposes_adjustment_sends_summary_and_trainer_approves(self):
		diet = recommend_diet(self.member)
		old_calories = diet.calories_target
		workout = recommend_workout(self.member, self.trainer)
		first_ex = workout.exercises.first()
		orig_sets = first_ex.sets

		today = timezone.localdate()
		ProgressLog.objects.create(member=self.member, recorded_at=today - timedelta(days=10), weight=Decimal("86.00"))
		ProgressLog.objects.create(member=self.member, recorded_at=today, weight=Decimal("86.40"))
		Attendance.objects.create(
			member=self.member,
			date=today - timedelta(days=10),
			check_in="07:00:00",
			status="present",
		)

		self.client.force_authenticate(user=self.trainer_user)
		sweep_res = self.client.post(
			"/api/accounts/coach/adjustments/run-weekly-review/",
			{"member_id": self.member.id, "anchor_date": today.isoformat()},
			format="json",
		)
		self.assertEqual(sweep_res.status_code, 200)
		self.assertEqual(sweep_res.data["summaries_created_or_updated"], 1)
		self.assertEqual(sweep_res.data["proposals_pending"], 1)

		proposal = CoachAdjustment.objects.get(member=self.member)
		self.assertEqual(proposal.trigger_reason, "both")
		self.assertEqual(proposal.status, "pending")
		self.assertTrue(WeeklyCoachSummary.objects.filter(member=self.member).exists())
		self.assertTrue(
			Notification.objects.filter(recipient=self.member_user, title="Weekly AI Coach Summary").exists()
		)

		self.client.force_authenticate(user=self.other_trainer_user)
		blocked = self.client.post(f"/api/accounts/coach/adjustments/{proposal.id}/approve/")
		self.assertEqual(blocked.status_code, 404)

		self.client.force_authenticate(user=self.trainer_user)
		approve_res = self.client.post(
			f"/api/accounts/coach/adjustments/{proposal.id}/approve/",
			{"trainer_notes": "Approved deload + mild deficit"},
			format="json",
		)
		self.assertEqual(approve_res.status_code, 200)
		self.assertEqual(approve_res.data["status"], "approved")

		diet.refresh_from_db()
		first_ex.refresh_from_db()
		self.assertEqual(diet.calories_target, old_calories - 150)
		self.assertLessEqual(first_ex.sets, orig_sets)
		self.assertTrue(
			Notification.objects.filter(recipient=self.member_user, title="Coach Approved Plan Adjustment").exists()
		)

		self.client.force_authenticate(user=self.member_user)
		sum_res = self.client.get("/api/accounts/coach/summaries/")
		self.assertEqual(sum_res.status_code, 200)
		self.assertEqual(sum_res.data["count"], 1)


class NutritionLoggingTests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.member_user = get_user_model().objects.create_user(
			username="nutri-member",
			password="StrongPassword123!",
			role="member",
		)
		self.member = Member.objects.create(
			user=self.member_user,
			age=28,
			height=172,
			weight=74,
			gender="male",
			goal="maintenance",
			activity_level="moderate",
			fitness_level="intermediate",
			diet_preference="non_vegetarian",
		)
		self.plan = DietPlan.objects.create(
			member=self.member,
			name="Kerala Balanced Plan",
			goal="maintenance",
			calories_target=2000,
		)

	def test_kerala_indian_foods_seeded_and_meal_log_daily_summary(self):
		self.assertGreaterEqual(FoodItem.objects.count(), 25)
		self.client.force_authenticate(user=self.member_user)

		foods_res = self.client.get("/api/accounts/foods/", {"search": "Puttu"})
		self.assertEqual(foods_res.status_code, 200)
		self.assertGreaterEqual(foods_res.data["count"], 1)
		puttu_id = foods_res.data["results"][0]["id"]

		log1 = self.client.post(
			"/api/accounts/meal-logs/",
			{"food_item": puttu_id, "meal_type": "breakfast", "servings": "1.50"},
			format="json",
		)
		self.assertEqual(log1.status_code, 201)
		self.assertEqual(log1.data["diet_plan"], self.plan.id)
		self.assertEqual(log1.data["calories"], 570)

		log2 = self.client.post(
			"/api/accounts/meal-logs/",
			{
				"meal_type": "lunch",
				"food_name": "Custom Grilled Fish Bowl",
				"calories": 430,
				"protein_g": "35.0",
				"carbs_g": "40.0",
				"fats_g": "12.0",
			},
			format="json",
		)
		self.assertEqual(log2.status_code, 201)

		summary = self.client.get("/api/accounts/meal-logs/daily-summary/")
		self.assertEqual(summary.status_code, 200)
		self.assertEqual(summary.data["planned"]["calories"], 2000)
		self.assertEqual(summary.data["eaten"]["calories"], 1000)
		self.assertEqual(summary.data["remaining"]["calories"], 1000)
		self.assertEqual(summary.data["adherence_pct"], 50)
		self.assertEqual(len(summary.data["logs"]), 2)


class RetentionDashboardTests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.admin_user = get_user_model().objects.create_user(
			username="ret-admin",
			password="StrongPassword123!",
			role="admin",
		)
		self.member_user = get_user_model().objects.create_user(
			username="ret-at-risk",
			password="StrongPassword123!",
			role="member",
		)
		today = timezone.localdate()
		self.member = Member.objects.create(
			user=self.member_user,
			date_of_birth=today.replace(year=1996),
			join_date=today - timedelta(days=50),
		)
		plan = MembershipPlan.objects.create(name="Gold", duration_months=1, price=Decimal("1000.00"))
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=plan,
			start_date=today - timedelta(days=27),
			end_date=today + timedelta(days=3),
			status="active",
		)
		Payment.objects.create(
			enrollment=self.enrollment,
			amount=Decimal("1180.00"),
			payment_method="upi",
			status="pending",
		)
		for offset in (25, 27, 29, 31, 33, 35):
			Attendance.objects.create(
				member=self.member,
				date=today - timedelta(days=offset),
				check_in="08:00:00",
				status="present",
			)

	def test_retention_scoring_inactive_birthdays_and_one_tap_reminder(self):
		self.client.force_authenticate(user=self.member_user)
		self.assertEqual(self.client.get("/api/accounts/retention/dashboard/").status_code, 403)

		self.client.force_authenticate(user=self.admin_user)
		res = self.client.get("/api/accounts/retention/dashboard/")
		self.assertEqual(res.status_code, 200)
		self.assertGreaterEqual(res.data["summary"]["high_risk_count"], 1)
		risk_row = next(r for r in res.data["at_risk"] if r["member_id"] == self.member.id)
		self.assertEqual(risk_row["risk_level"], "high")
		self.assertGreaterEqual(risk_row["risk_score"], 70)
		self.assertTrue(any(r["member_id"] == self.member.id for r in res.data["inactive_members"]))
		self.assertTrue(any(r["member_id"] == self.member.id and r["is_today"] for r in res.data["upcoming_birthdays"]))

		rem_res = self.client.post(
			"/api/accounts/retention/send-reminder/",
			{"member_id": self.member.id, "reminder_type": "birthday"},
			format="json",
		)
		self.assertEqual(rem_res.status_code, 200)
		self.assertTrue(rem_res.data["sent"])
		self.assertTrue(
			Notification.objects.filter(recipient=self.member_user, title="Happy Birthday from FitSphere!").exists()
		)


class SubscriptionFreezeAndFinanceTests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.admin_user = get_user_model().objects.create_user(
			username="fin-admin",
			password="StrongPassword123!",
			role="admin",
		)
		self.member_user = get_user_model().objects.create_user(
			username="fin-member",
			password="StrongPassword123!",
			role="member",
		)
		self.member = Member.objects.create(user=self.member_user)
		self.plan = MembershipPlan.objects.create(
			name="Pro Plan",
			price=Decimal("1000.00"),
			duration_months=1,
			active=True,
		)
		self.today = timezone.localdate()
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date=self.today - timedelta(days=5),
			end_date=self.today + timedelta(days=25),
			discount_amount=Decimal("0.00"),
			gst_rate=Decimal("18.00"),
			status="active",
		)

	def test_fixed_and_open_ended_freeze_blocks_qr_checkin_and_extends_end_date(self):
		self.client.force_authenticate(user=self.admin_user)
		freeze_res = self.client.post(
			f"/api/accounts/enrollments/{self.enrollment.id}/freeze/",
			{
				"frozen_from": self.today.isoformat(),
				"frozen_until": (self.today + timedelta(days=5)).isoformat(),
				"reason": "Travel",
			},
			format="json",
		)
		self.assertEqual(freeze_res.status_code, 200)
		self.assertEqual(freeze_res.data["status"], "frozen")

		blocked_qr = self.client.post(
			"/api/accounts/attendance/qr-scan/",
			{"qr_code": f"FITSPHERE-MEMBER:{self.member.qr_token}"},
			format="json",
		)
		self.assertEqual(blocked_qr.status_code, 400)
		self.assertIn("frozen", str(blocked_qr.data).lower())

		unfreeze_res = self.client.post(f"/api/accounts/enrollments/{self.enrollment.id}/unfreeze/")
		self.assertEqual(unfreeze_res.status_code, 200)
		self.assertEqual(unfreeze_res.data["status"], "active")
		self.enrollment.refresh_from_db()
		self.assertGreater(self.enrollment.end_date, self.today + timedelta(days=25))

		open_freeze = self.client.post(
			f"/api/accounts/enrollments/{self.enrollment.id}/freeze/",
			{"reason": "Injury break"},
			format="json",
		)
		self.assertEqual(open_freeze.status_code, 200)
		self.assertIsNone(open_freeze.data["frozen_until"])

		blocked_open = self.client.post(
			"/api/accounts/attendance/qr-scan/",
			{"qr_code": f"FITSPHERE-MEMBER:{self.member.qr_token}"},
			format="json",
		)
		self.assertEqual(blocked_open.status_code, 400)

	def test_pending_dues_partial_payments_and_income_vs_expense(self):
		self.client.force_authenticate(user=self.admin_user)
		self.enrollment.status = "pending_payment"
		self.enrollment.save(update_fields=["status"])

		partial = self.client.post(
			"/api/accounts/payments/",
			{
				"enrollment": self.enrollment.id,
				"amount": "500.00",
				"payment_method": "upi",
				"status": "paid",
			},
			format="json",
		)
		self.assertEqual(partial.status_code, 201)

		dues_res = self.client.get("/api/accounts/payments/pending-dues/")
		self.assertEqual(dues_res.status_code, 200)
		self.assertEqual(dues_res.data["count"], 1)
		self.assertEqual(dues_res.data["results"][0]["due_amount"], "680.00")

		exp_res = self.client.post(
			"/api/accounts/expenses/",
			{
				"title": "Gym Rent",
				"category": "rent",
				"amount": "200.00",
				"expense_date": self.today.isoformat(),
			},
			format="json",
		)
		self.assertEqual(exp_res.status_code, 201)

		chart_res = self.client.get("/api/accounts/expenses/income-vs-expense/?months=3")
		self.assertEqual(chart_res.status_code, 200)
		self.assertEqual(chart_res.data["total_income"], "500.00")
		self.assertEqual(chart_res.data["total_expense"], "200.00")
		self.assertEqual(chart_res.data["net_profit"], "300.00")


class EngagementTests(TestCase):
	def setUp(self):
		self.client = APIClient()
		self.trainer_user = get_user_model().objects.create_user(
			username="eng-trainer",
			password="StrongPassword123!",
			role="trainer",
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="HIIT",
			experience=4,
			qualification="ACE",
			salary=32000,
		)
		self.m1_user = get_user_model().objects.create_user(
			username="eng-m1",
			password="StrongPassword123!",
			role="member",
		)
		self.m2_user = get_user_model().objects.create_user(
			username="eng-m2",
			password="StrongPassword123!",
			role="member",
		)
		self.m1 = Member.objects.create(user=self.m1_user, assigned_trainer=self.trainer)
		self.m2 = Member.objects.create(user=self.m2_user, assigned_trainer=self.trainer)
		today = timezone.localdate()
		plan = MembershipPlan.objects.create(name="Eng Plan", price="1000.00", duration_months=1, active=True)
		for m in (self.m1, self.m2):
			MembershipEnrollment.objects.create(
				member=m, plan=plan, start_date=today, end_date=today + timedelta(days=30), status="active"
			)

	def test_session_waitlist_promotes_on_cancellation(self):
		today = timezone.localdate()
		session = GymSession.objects.create(
			title="Small Group Kettlebell",
			session_type="group_class",
			trainer=self.trainer,
			date=today + timedelta(days=2),
			start_time="08:00:00",
			end_time="09:00:00",
			capacity=1,
		)
		self.client.force_authenticate(user=self.m1_user)
		self.assertEqual(self.client.post(f"/api/accounts/sessions/{session.id}/book/").status_code, 201)

		self.client.force_authenticate(user=self.m2_user)
		self.assertEqual(self.client.post(f"/api/accounts/sessions/{session.id}/book/").status_code, 400)
		wait_res = self.client.post(f"/api/accounts/sessions/{session.id}/join-waitlist/")
		self.assertEqual(wait_res.status_code, 201)
		self.assertEqual(wait_res.data["status"], "waitlisted")

		self.client.force_authenticate(user=self.m1_user)
		cancel_res = self.client.post(f"/api/accounts/sessions/{session.id}/cancel-booking/")
		self.assertEqual(cancel_res.status_code, 200)

		promoted = SessionBooking.objects.get(session=session, member=self.m2)
		self.assertEqual(promoted.status, "booked")
		self.assertTrue(Notification.objects.filter(recipient=self.m2_user, title="Waitlist Spot Confirmed!").exists())

	def test_badges_challenges_ratings_goals_and_progress_photos(self):
		today = timezone.localdate()
		Attendance.objects.create(member=self.m1, date=today, check_in="07:00:00", status="present")

		self.client.force_authenticate(user=self.trainer_user)
		ch_res = self.client.post(
			"/api/accounts/challenges/",
			{
				"title": "December 10-Day Push",
				"metric": "custom",
				"target_value": 2,
				"start_date": today.isoformat(),
				"end_date": (today + timedelta(days=14)).isoformat(),
			},
			format="json",
		)
		self.assertEqual(ch_res.status_code, 201)
		cid = ch_res.data["id"]

		self.client.force_authenticate(user=self.m1_user)
		self.assertEqual(self.client.post(f"/api/accounts/challenges/{cid}/join/").status_code, 200)
		prog_res = self.client.post(f"/api/accounts/challenges/{cid}/log-progress/", {"delta": 2}, format="json")
		self.assertTrue(prog_res.data["completed"])

		goal_res = self.client.post(
			"/api/accounts/goals/",
			{
				"title": "Drop to 72 kg",
				"goal_type": "weight",
				"current_value": "74.00",
				"target_value": "72.00",
				"unit": "kg",
				"target_date": (today + timedelta(days=30)).isoformat(),
				"status": "completed",
			},
			format="json",
		)
		self.assertEqual(goal_res.status_code, 201)

		badges_res = self.client.get("/api/accounts/badges/my/")
		self.assertEqual(badges_res.status_code, 200)
		self.assertGreaterEqual(badges_res.data["earned_count"], 3)

		review_res = self.client.post(
			"/api/accounts/trainer-reviews/",
			{
				"trainer": self.trainer.id,
				"rating": 5,
				"communication_score": 5,
				"punctuality_score": 4,
				"knowledge_score": 5,
				"feedback": "Super clear form cues!",
			},
			format="json",
		)
		self.assertEqual(review_res.status_code, 201)
		t_detail = self.client.get(f"/api/accounts/trainers/{self.trainer.id}/")
		self.assertEqual(t_detail.data["average_rating"], 5.0)
		self.assertEqual(t_detail.data["rating_count"], 1)

		img_buf = io.BytesIO()
		Image.new("RGB", (10, 10), color="teal").save(img_buf, format="PNG")
		photo_file = SimpleUploadedFile("check.png", img_buf.getvalue(), content_type="image/png")
		photo_res = self.client.post(
			"/api/accounts/progress-photos/",
			{"image": photo_file, "caption": "Week 1 front"},
			format="multipart",
		)
		self.assertEqual(photo_res.status_code, 201)
		self.assertTrue(photo_res.data["image_url"])
		self.client.delete(f"/api/accounts/progress-photos/{photo_res.data['id']}/")


class ReportsPdfAndWorkoutLogTests(TestCase):
	def setUp(self):
		User = get_user_model()
		self.client = APIClient()
		self.admin = User.objects.create_user(
			username="pdf-admin", password="StrongPassword123!", role="admin"
		)
		self.trainer_user = User.objects.create_user(
			username="pdf-trainer", password="StrongPassword123!", role="trainer"
		)
		self.trainer = Trainer.objects.create(
			user=self.trainer_user,
			specialization="Strength",
			experience=6,
			qualification="CSCS",
			salary=Decimal("32000.00"),
		)
		self.member_user = User.objects.create_user(
			username="pr-member", password="StrongPassword123!", role="member"
		)
		self.member = Member.objects.create(
			user=self.member_user,
			assigned_trainer=self.trainer,
			phone="9876500112",
		)
		self.plan = MembershipPlan.objects.create(
			name="Pro Gold", tier="gold", price=Decimal("2500.00"), duration_months=1, active=True
		)
		today = timezone.localdate()
		self.enrollment = MembershipEnrollment.objects.create(
			member=self.member,
			plan=self.plan,
			start_date=today,
			end_date=today + timedelta(days=30),
			status="active",
		)
		Payment.objects.create(
			enrollment=self.enrollment,
			amount=Decimal("2500.00"),
			payment_method="upi",
			status="paid",
			payment_date=today,
		)
		Expense.objects.create(
			title="Electricity Bill",
			category="utilities",
			amount=Decimal("4200.00"),
			expense_date=today,
			recorded_by=self.admin,
		)
		self.workout = WorkoutPlan.objects.create(
			trainer=self.trainer,
			member=self.member,
			title="Upper Body Strength",
			description="Compound lifts",
		)
		self.bench = Exercise.objects.create(
			workout=self.workout,
			name="Barbell Bench Press",
			sets=4,
			reps=8,
			rest_seconds=90,
		)

	def test_pdf_report_exports(self):
		self.client.force_authenticate(user=self.admin)
		for report_type in ("monthly", "payments", "enrollments", "attendance", "expenses"):
			res = self.client.get(f"/api/accounts/reports/export/?type={report_type}&format=pdf")
			self.assertEqual(res.status_code, 200)
			self.assertEqual(res["Content-Type"], "application/pdf")
			self.assertTrue(res.content.startswith(b"%PDF"))

	def test_workout_logging_and_personal_records(self):
		self.client.force_authenticate(user=self.member_user)
		log1 = self.client.post(
			"/api/accounts/workout-logs/",
			{
				"exercise": self.bench.id,
				"sets_completed": 4,
				"reps_completed": 8,
				"weight_kg": "60.00",
				"notes": "Felt strong",
			},
			format="json",
		)
		self.assertEqual(log1.status_code, 201)
		self.assertEqual(log1.data["exercise_name"], "Barbell Bench Press")
		self.assertTrue(log1.data["is_pr"])
		self.assertEqual(Decimal(str(log1.data["estimated_1rm"])), Decimal("76.00"))

		log2 = self.client.post(
			"/api/accounts/workout-logs/",
			{
				"exercise": self.bench.id,
				"sets_completed": 4,
				"reps_completed": 6,
				"weight_kg": "55.00",
			},
			format="json",
		)
		self.assertEqual(log2.status_code, 201)
		self.assertFalse(log2.data["is_pr"])

		log3 = self.client.post(
			"/api/accounts/workout-logs/",
			{
				"exercise": self.bench.id,
				"sets_completed": 3,
				"reps_completed": 5,
				"weight_kg": "70.00",
			},
			format="json",
		)
		self.assertEqual(log3.status_code, 201)
		self.assertTrue(log3.data["is_pr"])

		prs = self.client.get("/api/accounts/workout-logs/personal-records/")
		self.assertEqual(prs.status_code, 200)
		self.assertEqual(len(prs.data), 1)
		self.assertEqual(prs.data[0]["exercise_name"], "Barbell Bench Press")
		self.assertEqual(Decimal(str(prs.data[0]["best_weight_kg"])), Decimal("70.00"))
		self.assertEqual(prs.data[0]["total_logs"], 3)










