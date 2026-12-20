import json
from django.conf import settings
from django.db import transaction

from accounts.models import DietMeal, DietPlan, Exercise, Trainer, WorkoutPlan
from accounts.services.diet_recommender import (
    _profile_values,
    recommend_diet,
)
from accounts.services.health_constraints import (
    apply_diet_health_constraints,
    apply_workout_health_constraints,
    parse_health_text,
)
from accounts.services.ollama_client import OllamaError, generate_json
from accounts.services.recommendation_schemas import (
    RecommendationValidationError,
    validate_diet_recommendation,
    validate_workout_recommendation,
)
from accounts.services.workout_recommender import (
    _validate_member,
    recommend_workout,
)


class AIRecommendationError(RuntimeError):
    """Raised only when AI and the configured fallback both cannot recommend."""


def _enabled():
    return getattr(settings, "AI_RECOMMENDATIONS_ENABLED", False)


def _diet_profile(member):
    age, height, weight, gender, _activity_factor = _profile_values(member)
    _, health = parse_health_text(member)
    return {
        "age": int(age),
        "height_cm": height,
        "weight_kg": weight,
        "gender": gender,
        "goal": (member.goal or "general_fitness").strip().lower(),
        "activity_level": (member.activity_level or "moderate").lower(),
        "fitness_level": (member.fitness_level or "beginner").lower(),
        "diet_preference": (member.diet_preference or "non_vegetarian").lower(),
        "dietary_restrictions": [item.strip() for item in (member.dietary_restrictions or "").split(",") if item.strip()],
        **health,
    }


def _workout_profile(member):
    age, height, weight, gender, _goal, activity, fitness = _validate_member(member)
    _, health = parse_health_text(member)
    return {
        "age": int(age),
        "height_cm": height,
        "weight_kg": weight,
        "gender": gender,
        "goal": (member.goal or "general_fitness").strip().lower().replace("-", "_").replace(" ", "_"),
        "activity_level": activity,
        "fitness_level": fitness,
        **health,
    }


def _prompt(kind, profile):
    if kind == "diet":
        output = {
            "type": "diet",
            "goal": "weight_loss|muscle_gain|maintenance|general_fitness",
            "calories_target": 2000,
            "meals": [{
                "meal_type": "breakfast|mid_morning|lunch|evening_snack|dinner",
                "food": "food description",
                "quantity": "serving size",
                "notes": "optional note",
            }],
        }
    else:
        output = {
            "type": "workout",
            "goal": "weight_loss|muscle_gain|maintenance|general_fitness",
            "weekly_days": 4,
            "exercises": [{
                "day": 1,
                "weekday": "Monday",
                "split_focus": "Chest & Triceps",
                "name": "exercise name",
                "sets": 3,
                "reps": 10,
                "rest_seconds": 60,
                "notes": "optional form cue",
            }],
        }
    extra_rule = (
        " Include 5 to 6 exercises for each training day, assigning a distinct weekday and body-part split_focus per day based on the goal (for example Monday: Chest & Triceps, Tuesday: Back & Biceps)."
        if kind == "workout"
        else ""
    )
    return (
        "You are FitSphere's recommendation assistant. Return only valid JSON, with no markdown. "
        "Give practical, non-medical fitness guidance and strictly respect member injuries, medical_conditions, and medications. "
        "Do not include identity, credentials, or database fields."
        f"{extra_rule} Recommendation type: {kind}. Member profile: {json.dumps(profile)}. "
        f"Required JSON shape: {json.dumps(output)}."
    )


def _try_ai(kind, profile):
    payload = generate_json(_prompt(kind, profile))
    if kind == "diet":
        return validate_diet_recommendation(payload, profile)
    return validate_workout_recommendation(payload)


def recommend_diet_with_ai(member, use_ai=None):
    """Use validated Ollama output or the existing deterministic diet fallback."""
    _diet_profile(member)
    ai_enabled = _enabled() if use_ai is None else bool(use_ai)
    if not ai_enabled:
        return recommend_diet(member), "rule_based"
    try:
        profile = _diet_profile(member)
        recommendation = _try_ai("diet", profile)
        with transaction.atomic():
            raw_meals = [
                (meal["meal_type"], meal["food"], meal["quantity"], set())
                for meal in recommendation["meals"]
            ]
            cal_target, _, constrained_meals, health_summary = apply_diet_health_constraints(
                recommendation["calories_target"], 1.5, raw_meals, member
            )
            notes_by_idx = [meal["notes"] for meal in recommendation["meals"]]
            plan = DietPlan.objects.create(
                member=member,
                name=f"AI {recommendation['goal'].replace('_', ' ').title()} Diet Plan",
                goal=recommendation["goal"],
                description=f"AI-assisted recommendation validated by FitSphere.{health_summary}",
                calories_target=cal_target,
            )
            DietMeal.objects.bulk_create([
                DietMeal(
                    diet_plan=plan,
                    meal_type=mt,
                    food=food,
                    quantity=qty,
                    notes=notes_by_idx[idx],
                )
                for idx, (mt, food, qty, _tags) in enumerate(constrained_meals)
            ])
        return plan, "ollama"
    except (OllamaError, RecommendationValidationError, ValueError, TypeError, json.JSONDecodeError):
        return recommend_diet(member), "rule_based"


def recommend_workout_with_ai(member, trainer=None, use_ai=None):
    """Use validated Ollama output or the existing deterministic workout fallback."""
    _workout_profile(member)
    ai_enabled = _enabled() if use_ai is None else bool(use_ai)
    if not ai_enabled:
        return recommend_workout(member, trainer), "rule_based"
    try:
        profile = _workout_profile(member)
        recommendation = _try_ai("workout", profile)
        trainer = trainer or Trainer.objects.order_by("id").first()
        if trainer is None:
            return recommend_workout(member), "rule_based"
        with transaction.atomic():
            raw_ai = [
                {
                    "name": exercise["name"],
                    "focus": exercise.get("notes") or exercise.get("split_focus") or "",
                    "day": exercise["day"],
                    "weekday": exercise.get("weekday", ""),
                    "split_focus": exercise.get("split_focus", ""),
                    "ai_notes": exercise.get("notes", ""),
                }
                for exercise in recommendation["exercises"]
            ]
            constrained_ai, screening_summary, _ = apply_workout_health_constraints(
                raw_ai,
                member,
                recommendation["exercises"][0]["sets"],
                recommendation["exercises"][0]["reps"],
                recommendation["exercises"][0]["rest_seconds"],
            )
            plan = WorkoutPlan.objects.create(
                trainer=trainer,
                member=member,
                title=f"AI {recommendation['goal'].replace('_', ' ').title()} Workout Plan",
                description=(
                    f"{recommendation['weekly_days']}-day AI-assisted plan validated by FitSphere.{screening_summary}"
                ),
            )
            Exercise.objects.bulk_create([
                Exercise(
                    workout=plan,
                    name=item["name"],
                    sets=item["sets"],
                    reps=item["reps"],
                    rest_seconds=item["rest_seconds"],
                    notes=(
                        f"Day {item['day']} ({item['weekday']} - {item['split_focus']}): {item['ai_notes']}{item['extra_note']}"
                        if item.get("weekday") and item.get("split_focus")
                        else f"Day {item['day']}: {item['ai_notes']}{item['extra_note']}"
                    ),
                )
                for item in constrained_ai
            ])
        return plan, "ollama"
    except (OllamaError, RecommendationValidationError, ValueError, TypeError, json.JSONDecodeError):
        return recommend_workout(member, trainer), "rule_based"
