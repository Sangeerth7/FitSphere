from django.db import transaction

from accounts.models import Exercise, Trainer, WorkoutPlan
from accounts.services.health_constraints import apply_workout_health_constraints


class WorkoutRecommendationError(ValueError):
	"""Raised when a member cannot safely receive a workout recommendation."""


ACTIVITY_DAYS = {
	"sedentary": 3,
	"light": 3,
	"moderate": 4,
	"high": 5,
	"very_high": 5,
}

FITNESS_SETTINGS = {
	"beginner": {"sets": 3, "reps": 10, "rest": 90},
	"intermediate": {"sets": 3, "reps": 12, "rest": 60},
	"advanced": {"sets": 4, "reps": 10, "rest": 45},
}

# Weekly split schedules keyed by goal -> workout_days -> list of (weekday, body_part_focus, exercises)
SPLIT_TEMPLATES = {
	"muscle_gain": {
		3: [
			("Monday", "Chest, Shoulders & Triceps", [
				("Barbell Bench Press", "Primary compound chest strength"),
				("Incline Dumbbell Press", "Upper-chest hypertrophy"),
				("Dumbbell Shoulder Press", "Anterior and medial deltoids"),
				("Lateral Raises", "Side-delt width"),
				("Cable Chest Fly", "Chest squeeze and stretch"),
				("Tricep Rope Pushdown", "Lateral tricep isolation"),
			]),
			("Wednesday", "Back & Biceps", [
				("Lat Pulldown", "Upper-back width"),
				("Barbell Bent-Over Row", "Mid-back thickness"),
				("Seated Cable Row", "Rhomboid and scapular control"),
				("Face Pulls", "Rear delts and posture"),
				("Barbell Bicep Curl", "Overall bicep mass"),
				("Hammer Curl", "Brachialis and forearm strength"),
			]),
			("Friday", "Legs & Core", [
				("Barbell Squat", "Overall quad and glute strength"),
				("Romanian Deadlift", "Hamstring and posterior chain"),
				("Leg Press", "Controlled quad hypertrophy"),
				("Seated Leg Curl", "Hamstring isolation"),
				("Standing Calf Raises", "Full-range calf development"),
				("Hanging Knee Raises", "Lower-abs stability"),
			]),
		],
		4: [
			("Monday", "Chest & Triceps", [
				("Barbell Bench Press", "Flat compound chest press"),
				("Incline Dumbbell Press", "Upper-chest development"),
				("Pec Deck Fly", "Controlled chest contraction"),
				("Chest Dips", "Lower-chest and tricep power"),
				("Overhead Tricep Extension", "Long-head tricep stretch"),
				("Tricep Rope Pushdown", "Tricep lockout finish"),
			]),
			("Tuesday", "Back & Biceps", [
				("Wide-Grip Lat Pulldown", "Latissimus width"),
				("Barbell Bent-Over Row", "Mid-back thickness"),
				("Single-Arm Dumbbell Row", "Unilateral lat drive"),
				("Seated Cable Row", "Scapular retraction"),
				("EZ-Bar Bicep Curl", "Bicep peak contraction"),
				("Incline Dumbbell Hammer Curl", "Brachialis thickness"),
			]),
			("Thursday", "Legs & Core", [
				("Barbell Back Squat", "Primary lower-body mass"),
				("Romanian Deadlift", "Hamstring and glute hinge"),
				("Leg Press", "Controlled quad overload"),
				("Walking Lunges", "Single-leg balance and glutes"),
				("Standing Calf Raises", "Calf hypertrophy"),
				("Weighted Plank", "Bracing and core stability"),
			]),
			("Friday", "Shoulders & Arms", [
				("Seated Overhead Press", "Primary shoulder mass"),
				("Dumbbell Lateral Raises", "Medial-delt width"),
				("Rear Delt Fly", "Posterior shoulder balance"),
				("Dumbbell Shrugs", "Upper-trap strength"),
				("Preacher Curl", "Strict bicep isolation"),
				("Close-Grip Bench Press", "Heavy tricep builder"),
			]),
		],
		5: [
			("Monday", "Chest & Triceps", [
				("Barbell Bench Press", "Flat compound chest press"),
				("Incline Dumbbell Press", "Upper-chest hypertrophy"),
				("Cable Crossover", "Inner-chest squeeze"),
				("Chest Dips", "Lower-chest and tricep drive"),
				("Skull Crushers", "Medial and long-head triceps"),
				("Tricep Rope Pushdown", "Clean tricep burnout"),
			]),
			("Tuesday", "Back & Biceps", [
				("Pull-Ups / Lat Pulldown", "Vertical pulling width"),
				("Barbell Row", "Horizontal mid-back power"),
				("T-Bar / Chest-Supported Row", "Upper-back density"),
				("Straight-Arm Pulldown", "Lat isolation"),
				("Barbell Bicep Curl", "Heavy bicep flexion"),
				("Hammer Curl", "Brachialis and forearm size"),
			]),
			("Wednesday", "Legs", [
				("Barbell Back Squat", "Primary quad and glute strength"),
				("Romanian Deadlift", "Hamstring stretch and hinge"),
				("Leg Press", "High-volume quad work"),
				("Lying Leg Curl", "Hamstring isolation"),
				("Leg Extension", "Quad definition"),
				("Standing Calf Raises", "Full-stretch calf reps"),
			]),
			("Thursday", "Shoulders & Traps", [
				("Standing Overhead Barbell Press", "Full-shoulder strength"),
				("Arnold Press", "Front and medial delts"),
				("Dumbbell Lateral Raises", "Side-delt width"),
				("Face Pulls", "Rear delts and rotator cuff"),
				("Reverse Pec Deck", "Rear-delt isolation"),
				("Barbell Shrugs", "Upper-trap development"),
			]),
			("Friday", "Arms & Core", [
				("Close-Grip Bench Press", "Heavy compound triceps"),
				("Overhead Dumbbell Tricep Extension", "Long-head tricep stretch"),
				("EZ-Bar Preacher Curl", "Strict bicep peak"),
				("Concentration Curl", "Mind-muscle bicep isolation"),
				("Hanging Leg Raises", "Lower-abdominal control"),
				("Cable Woodchoppers", "Rotational core strength"),
			]),
		],
	},
	"weight_loss": {
		3: [
			("Monday", "Upper Body & Core Burn", [
				("Push-Ups", "Chest and tricep endurance"),
				("Dumbbell Row", "Upper-back posture and calorie burn"),
				("Dumbbell Shoulder Press", "Upper-body conditioning"),
				("Mountain Climbers", "High-output core cardio"),
				("Plank Shoulder Taps", "Anti-rotation core stability"),
			]),
			("Wednesday", "Lower Body & Glutes", [
				("Bodyweight / Goblet Squat", "Large muscle-group calorie burn"),
				("Walking Lunges", "Single-leg conditioning"),
				("Glute Bridges", "Posterior-chain activation"),
				("Step-Ups", "Unilateral leg stamina"),
				("Jumping Jacks", "Cardiovascular elevation"),
			]),
			("Friday", "Full Body HIIT & Conditioning", [
				("Kettlebell / Dumbbell Thrusters", "Full-body metabolic drive"),
				("Renegade Row", "Back and core under fatigue"),
				("Reverse Lunges", "Lower-body stamina"),
				("Burpees (Controlled)", "Total-body fat burn"),
				("Forearm Plank", "Core endurance finisher"),
			]),
		],
		4: [
			("Monday", "Chest, Triceps & Core", [
				("Incline Push-Ups / Bench Press", "Chest strength base"),
				("Dumbbell Chest Fly", "Upper-body muscular tone"),
				("Tricep Dips", "Arm endurance"),
				("Mountain Climbers", "High-tempo core cardio"),
				("Bicycle Crunches", "Oblique and ab burn"),
			]),
			("Tuesday", "Back, Biceps & Conditioning", [
				("Lat Pulldown", "Back engagement"),
				("Dumbbell Bent-Over Row", "Upper-back calorie expenditure"),
				("Alternating Bicep Curls", "Superset arm tone"),
				("Face Pulls", "Posture and rear delts"),
				("High Knees", "Cardio conditioning finisher"),
			]),
			("Thursday", "Legs & Glutes Burn", [
				("Goblet Squat", "Deep lower-body strength"),
				("Walking Lunges", "Quad and glute endurance"),
				("Romanian Dumbbell Deadlift", "Hamstring and glute tone"),
				("Step-Ups", "Cardio-leg stamina"),
				("Wall Sit", "Isometric quad finisher"),
			]),
			("Friday", "Full Body HIIT & Core", [
				("Dumbbell Thrusters", "Total-body metabolic output"),
				("Kettlebell Swings", "Posterior-chain power cardio"),
				("Jumping Jacks", "Heart-rate elevation"),
				("Russian Twists", "Rotational core work"),
				("Forearm Plank", "Full-core stability"),
			]),
		],
		5: [
			("Monday", "Chest & Triceps + Core", [
				("Dumbbell Bench Press", "Chest strength foundation"),
				("Incline Push-Ups", "Upper-chest endurance"),
				("Tricep Rope Pushdown", "Arm toning"),
				("Mountain Climbers", "Metabolic core work"),
				("Forearm Plank", "Core bracing finisher"),
			]),
			("Tuesday", "Back & Biceps + Conditioning", [
				("Lat Pulldown", "Back width and calorie burn"),
				("Seated Cable Row", "Mid-back endurance"),
				("Dumbbell Hammer Curl", "Arm strength"),
				("Face Pulls", "Postural balance"),
				("Rowing Machine / Shadow Boxing", "Steady cardio burn"),
			]),
			("Wednesday", "Legs & Glutes", [
				("Goblet Squat", "Quad and glute drive"),
				("Walking Lunges", "Single-leg calorie burn"),
				("Romanian Dumbbell Deadlift", "Hamstring conditioning"),
				("Step-Ups", "Athletic lower-body stamina"),
				("Standing Calf Raises", "Lower-leg endurance"),
			]),
			("Thursday", "Shoulders & Core Burn", [
				("Dumbbell Shoulder Press", "Overhead endurance"),
				("Lateral Raises", "Shoulder definition"),
				("Upright Dumbbell Row", "Upper-trap and delt tone"),
				("Bicycle Crunches", "Abdominal burn"),
				("Dead Bug", "Deep core control"),
			]),
			("Friday", "Full Body HIIT & Cardio", [
				("Dumbbell Thrusters", "High-output full body"),
				("Kettlebell Swings", "Hip-hinge conditioning"),
				("Burpees (Controlled)", "Metabolic peak"),
				("Jumping Jacks", "Active recovery cardio"),
				("Side Plank", "Oblique endurance"),
			]),
		],
	},
	"general_fitness": {
		3: [
			("Monday", "Push & Core", [
				("Push-Ups / Dumbbell Press", "Upper-body pushing strength"),
				("Dumbbell Shoulder Press", "Overhead mobility and strength"),
				("Tricep Pushdown", "Arm support strength"),
				("Goblet Squat", "Lower-body balance"),
				("Forearm Plank", "Core stability"),
			]),
			("Wednesday", "Pull & Mobility", [
				("Lat Pulldown", "Upper-back strength"),
				("Dumbbell Row", "Postural back balance"),
				("Face Pulls", "Shoulder health"),
				("Dumbbell Bicep Curl", "Functional arm strength"),
				("Glute Bridges", "Hip mobility and glute activation"),
			]),
			("Friday", "Legs & Conditioning", [
				("Bodyweight / Goblet Squat", "Functional leg strength"),
				("Step-Ups", "Single-leg coordination"),
				("Walking Lunges", "Hip and leg endurance"),
				("Jumping Jacks", "Cardiovascular health"),
				("Bird Dog", "Spine and core control"),
			]),
		],
		4: [
			("Monday", "Chest & Triceps", [
				("Dumbbell Bench Press", "Balanced chest strength"),
				("Incline Push-Ups", "Upper-chest control"),
				("Cable Chest Fly", "Chest mobility and tone"),
				("Tricep Rope Pushdown", "Arm stability"),
				("Dead Bug", "Core coordination"),
			]),
			("Tuesday", "Back & Biceps", [
				("Lat Pulldown", "Vertical pulling strength"),
				("Seated Cable Row", "Postural back health"),
				("Face Pulls", "Shoulder posture"),
				("Dumbbell Bicep Curl", "Balanced arm strength"),
				("Superman Hold", "Lower-back endurance"),
			]),
			("Thursday", "Legs & Core", [
				("Goblet Squat", "Functional leg strength"),
				("Step-Ups", "Balance and knee stability"),
				("Romanian Dumbbell Deadlift", "Hamstring flexibility and strength"),
				("Standing Calf Raises", "Ankle and calf stability"),
				("Forearm Plank", "Core endurance"),
			]),
			("Friday", "Shoulders & Conditioning", [
				("Dumbbell Shoulder Press", "Overhead functional strength"),
				("Lateral Raises", "Shoulder stability"),
				("Walking Lunges", "Lower-body stamina"),
				("Jumping Jacks", "Cardiovascular fitness"),
				("Side Plank", "Lateral core balance"),
			]),
		],
		5: [
			("Monday", "Chest & Triceps", [
				("Dumbbell Bench Press", "Primary chest strength"),
				("Incline Dumbbell Press", "Upper-chest balance"),
				("Push-Ups", "Bodyweight pushing control"),
				("Tricep Rope Pushdown", "Tricep support"),
				("Forearm Plank", "Core stability"),
			]),
			("Tuesday", "Back & Biceps", [
				("Lat Pulldown", "Upper-back strength"),
				("Dumbbell Row", "Unilateral back balance"),
				("Face Pulls", "Shoulder health"),
				("Dumbbell Bicep Curl", "Arm strength"),
				("Hammer Curl", "Grip and forearm support"),
			]),
			("Wednesday", "Legs & Mobility", [
				("Goblet Squat", "Lower-body strength"),
				("Walking Lunges", "Hip mobility and balance"),
				("Romanian Dumbbell Deadlift", "Posterior-chain health"),
				("Step-Ups", "Single-leg coordination"),
				("Standing Calf Raises", "Lower-leg stability"),
			]),
			("Thursday", "Shoulders & Core", [
				("Seated Dumbbell Press", "Overhead control"),
				("Lateral Raises", "Shoulder stability"),
				("Rear Delt Fly", "Postural balance"),
				("Dead Bug", "Deep core control"),
				("Russian Twists", "Rotational core fitness"),
			]),
			("Friday", "Cardio & Full Body", [
				("Kettlebell Swings", "Hip power and stamina"),
				("Jumping Jacks", "Aerobic conditioning"),
				("Renegade Row", "Core and back integration"),
				("Bodyweight Squat", "Full-range leg endurance"),
				("Side Plank", "Core alignment"),
			]),
		],
	},
}


def _number(value, field_name):
	try:
		number = float(value)
	except (TypeError, ValueError):
		raise WorkoutRecommendationError(f"A valid {field_name} is required.")
	if number <= 0:
		raise WorkoutRecommendationError(f"A valid {field_name} is required.")
	return number


def _normalise_goal(value):
	goal = (value or "").strip().lower().replace("-", "_").replace(" ", "_")
	aliases = {
		"lose_weight": "weight_loss",
		"fat_loss": "weight_loss",
		"gain_muscle": "muscle_gain",
		"fitness": "general_fitness",
		"maintenance": "general_fitness",
		"maintain": "general_fitness",
	}
	return aliases.get(goal, goal)


def _validate_member(member):
	age = _number(getattr(member, "age", None), "age")
	height = _number(getattr(member, "height", None), "height")
	weight = _number(getattr(member, "weight", None), "weight")
	if not 13 <= age <= 100:
		raise WorkoutRecommendationError("Age must be between 13 and 100.")
	if not 100 <= height <= 250:
		raise WorkoutRecommendationError("Height must be between 100 and 250 cm.")
	if not 25 <= weight <= 350:
		raise WorkoutRecommendationError("Weight must be between 25 and 350 kg.")

	gender = (getattr(member, "gender", "") or "").strip().lower()
	if gender not in {"m", "male", "man", "f", "female", "woman"}:
		raise WorkoutRecommendationError("Gender is required for workout generation.")

	goal = _normalise_goal(getattr(member, "goal", None))
	if goal not in SPLIT_TEMPLATES:
		raise WorkoutRecommendationError("Goal must be weight loss, muscle gain, or general fitness.")

	activity = (getattr(member, "activity_level", "") or "").lower()
	fitness = (getattr(member, "fitness_level", "") or "").lower()
	if activity not in ACTIVITY_DAYS:
		raise WorkoutRecommendationError("A valid activity level is required.")
	if fitness not in FITNESS_SETTINGS:
		raise WorkoutRecommendationError("A valid fitness level is required.")
	return age, height, weight, gender, goal, activity, fitness


@transaction.atomic
def recommend_workout(member, trainer=None):
	"""Create a weekly goal-based split workout plan (5-6 exercises per day) for a member."""
	age, height, weight, gender, goal, activity, fitness = _validate_member(member)
	trainer = trainer or Trainer.objects.order_by("id").first()
	if trainer is None:
		raise WorkoutRecommendationError("At least one trainer is required to generate a workout plan.")

	settings = FITNESS_SETTINGS[fitness]
	workout_days = ACTIVITY_DAYS[activity]
	split_schedule = SPLIT_TEMPLATES[goal][workout_days]
	split_summary = " · ".join(f"{day_name[:3]}: {focus}" for day_name, focus, _ in split_schedule)

	raw_exercises = [
		{
			"day_num": day_num,
			"weekday": weekday,
			"body_part": body_part,
			"name": name,
			"focus": focus,
		}
		for day_num, (weekday, body_part, day_exercises) in enumerate(split_schedule, start=1)
		for name, focus in day_exercises
	]
	constrained_exercises, screening_summary, _ = apply_workout_health_constraints(
		raw_exercises,
		member,
		settings["sets"],
		settings["reps"],
		settings["rest"],
	)

	plan = WorkoutPlan.objects.create(
		trainer=trainer,
		member=member,
		title=f"{goal.replace('_', ' ').title()} {workout_days}-Day Split",
		description=(
			f"{workout_days}-day weekly split ({split_summary}) for a {fitness} member targeting {goal.replace('_', ' ')}. "
			f"Profile: age {int(age)}, {gender}, {height:g} cm, {weight:g} kg, {activity} activity.{screening_summary}"
		),
	)

	Exercise.objects.bulk_create([
		Exercise(
			workout=plan,
			name=item["name"],
			sets=item["sets"],
			reps=item["reps"],
			rest_seconds=item["rest_seconds"],
			notes=f"Day {item['day_num']} ({item['weekday']} - {item['body_part']}): {item['focus']}.{item['extra_note']}",
		)
		for item in constrained_exercises
	])
	return plan
