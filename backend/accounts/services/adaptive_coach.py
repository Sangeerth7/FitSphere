"""Weekly adaptive coaching engine comparing ProgressLog & attendance against goals."""

from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from accounts.models import (
    Attendance,
    CoachAdjustment,
    DietPlan,
    Member,
    ProgressLog,
    WeeklyCoachSummary,
    WorkoutPlan,
)
from accounts.services.notifications import create_notification
from accounts.services.workout_recommender import ACTIVITY_DAYS


def _expected_sessions(member):
    return ACTIVITY_DAYS.get((member.activity_level or "moderate").lower(), 4)


def _weekly_weight_trend(member, week_start, week_end):
    window_start = week_start - timedelta(days=7)
    logs = list(
        ProgressLog.objects.filter(
            member=member,
            recorded_at__gte=window_start,
            recorded_at__lte=week_end,
        ).order_by("recorded_at", "id")
    )
    if len(logs) < 2:
        latest = logs[-1] if logs else None
        return latest.weight if latest else None, latest.weight if latest else None, None, len(logs)
    first_w = logs[0].weight
    last_w = logs[-1].weight
    return first_w, last_w, (last_w - first_w).quantize(Decimal("0.01")), len(logs)


def _evaluate_triggers(member, weight_delta, log_count, att_current, att_prev, target_sessions):
    goal = (member.goal or "general_fitness").strip().lower().replace("-", "_").replace(" ", "_")
    weight_stall = False
    attendance_drop = False
    reasons = []

    if log_count >= 2 and weight_delta is not None:
        if goal in {"weight_loss", "lose_weight", "fat_loss"} and weight_delta > Decimal("-0.15"):
            weight_stall = True
            reasons.append(
                f"Weight change over the last 14 days was {weight_delta:+.2f} kg against a weight-loss goal."
            )
        elif goal in {"muscle_gain", "gain_muscle"} and weight_delta < Decimal("0.10"):
            weight_stall = True
            reasons.append(
                f"Weight change over the last 14 days was {weight_delta:+.2f} kg against a muscle-gain goal."
            )

    min_acceptable = max(1, (target_sessions + 1) // 2)
    if att_current < min_acceptable or (att_prev >= 2 and att_current <= att_prev - 2):
        attendance_drop = True
        reasons.append(
            f"Check-ins dropped to {att_current} session(s) this week (target {target_sessions}/wk, prior week {att_prev})."
        )

    if not weight_stall and not attendance_drop:
        return None
    if weight_stall and attendance_drop:
        trigger_reason = "both"
        adjustment_type = "both"
    elif weight_stall:
        trigger_reason = "weight_stall"
        adjustment_type = "calorie"
    else:
        trigger_reason = "attendance_drop"
        adjustment_type = "training_volume"

    return {
        "trigger_reason": trigger_reason,
        "adjustment_type": adjustment_type,
        "rationale": " ".join(reasons),
    }


def _short_summary_text(member, att_current, target_sessions, weight_delta, has_proposal):
    goal_label = (member.goal or "general fitness").replace("_", " ")
    if weight_delta is not None:
        trend_phrase = f"Weight shifted {weight_delta:+.1f} kg recently"
    else:
        trend_phrase = "Log a weekly weigh-in to sharpen trend tracking"

    consistency = (
        f"strong consistency ({att_current}/{target_sessions} sessions)"
        if att_current >= target_sessions
        else f"{att_current}/{target_sessions} planned sessions completed"
    )
    next_step = (
        "Your coach has a tailored calorie/volume adjustment waiting for review."
        if has_proposal
        else f"Stay steady on your {goal_label} routine next week!"
    )
    return f"Weekly Check-In: {consistency}. {trend_phrase}. {next_step}"


def run_weekly_coach_for_member(member, anchor_date=None):
    """Evaluate a member's last 7 days, create summary, and queue adjustment if needed."""
    week_end = anchor_date or timezone.localdate()
    week_start = week_end - timedelta(days=6)
    prev_start = week_start - timedelta(days=7)
    prev_end = week_start - timedelta(days=1)

    att_current = Attendance.objects.filter(
        member=member,
        status="present",
        date__gte=week_start,
        date__lte=week_end,
    ).count()
    att_prev = Attendance.objects.filter(
        member=member,
        status="present",
        date__gte=prev_start,
        date__lte=prev_end,
    ).count()
    target_sessions = _expected_sessions(member)
    weight_start, weight_end, weight_delta, log_count = _weekly_weight_trend(member, week_start, week_end)

    trigger = _evaluate_triggers(member, weight_delta, log_count, att_current, att_prev, target_sessions)

    proposal = None
    if trigger:
        active_diet = DietPlan.objects.filter(member=member).order_by("-created_at", "-id").first()
        active_workout = WorkoutPlan.objects.filter(member=member).order_by("-created_at", "-id").first()
        current_calories = active_diet.calories_target if active_diet else None
        current_sets = (
            sum(ex.sets for ex in active_workout.exercises.all())
            if active_workout
            else None
        )

        proposed_calories = None
        if trigger["adjustment_type"] in {"calorie", "both"} and current_calories:
            goal = (member.goal or "").lower()
            step = 150 if "muscle" in goal else -150
            proposed_calories = max(1200, min(5000, current_calories + step))

        proposed_volume_delta_pct = -20 if trigger["adjustment_type"] in {"training_volume", "both"} else 0

        existing = CoachAdjustment.objects.filter(member=member, week_start=week_start).first()
        if existing and existing.status != "pending":
            proposal = existing
        else:
            proposal, _ = CoachAdjustment.objects.update_or_create(
                member=member,
                week_start=week_start,
                defaults={
                    "trainer": member.assigned_trainer,
                    "week_end": week_end,
                    "trigger_reason": trigger["trigger_reason"],
                    "adjustment_type": trigger["adjustment_type"],
                    "current_calories": current_calories,
                    "proposed_calories": proposed_calories,
                    "current_weekly_sets": current_sets,
                    "proposed_volume_delta_pct": proposed_volume_delta_pct,
                    "rationale": trigger["rationale"],
                    "status": "pending",
                },
            )

    summary_text = _short_summary_text(
        member,
        att_current,
        target_sessions,
        weight_delta,
        has_proposal=bool(proposal and proposal.status == "pending"),
    )
    summary, created = WeeklyCoachSummary.objects.update_or_create(
        member=member,
        week_start=week_start,
        defaults={
            "week_end": week_end,
            "weight_start": weight_start,
            "weight_end": weight_end,
            "weight_delta": weight_delta,
            "attendance_count": att_current,
            "target_sessions": target_sessions,
            "summary_text": summary_text,
            "sent_notification": True,
        },
    )
    if created:
        create_notification(
            member.user,
            category="general",
            title="Weekly AI Coach Summary",
            message=summary_text,
        )
    return summary, proposal


def run_weekly_coach_sweep(queryset=None, anchor_date=None):
    """Run weekly adaptive evaluation across active members."""
    members = queryset if queryset is not None else Member.objects.filter(is_active=True).select_related("user", "assigned_trainer")
    summaries = []
    proposals = []
    for member in members:
        summary, proposal = run_weekly_coach_for_member(member, anchor_date=anchor_date)
        summaries.append(summary)
        if proposal is not None:
            proposals.append(proposal)
    return summaries, proposals


@transaction.atomic
def apply_coach_adjustment(adjustment, reviewer, approve=True, trainer_notes="", proposed_calories=None):
    """Approve or reject a trainer-reviewed coaching adjustment and update active plans."""
    adjustment.status = "approved" if approve else "rejected"
    adjustment.reviewed_by = reviewer
    adjustment.reviewed_at = timezone.now()
    if trainer_notes:
        adjustment.trainer_notes = trainer_notes
    if proposed_calories is not None:
        adjustment.proposed_calories = max(1200, min(5000, int(proposed_calories)))
    adjustment.save()

    if not approve:
        return adjustment

    changed_parts = []
    if adjustment.proposed_calories and adjustment.adjustment_type in {"calorie", "both"}:
        active_diet = DietPlan.objects.filter(member=adjustment.member).order_by("-created_at", "-id").first()
        if active_diet:
            active_diet.calories_target = adjustment.proposed_calories
            note = f"\nCoach adjustment ({adjustment.week_end}): updated to {adjustment.proposed_calories} kcal."
            active_diet.description = f"{active_diet.description or ''}{note}".strip()
            active_diet.save(update_fields=["calories_target", "description"])
            changed_parts.append(f"calories -> {adjustment.proposed_calories} kcal")

    if adjustment.proposed_volume_delta_pct and adjustment.adjustment_type in {"training_volume", "both"}:
        active_workout = WorkoutPlan.objects.filter(member=adjustment.member).order_by("-created_at", "-id").first()
        if active_workout:
            scale = 1 + (adjustment.proposed_volume_delta_pct / 100.0)
            for ex in active_workout.exercises.all():
                ex.sets = max(2, min(6, round(ex.sets * scale)))
                ex.save(update_fields=["sets"])
            note = f"\nCoach volume adjustment ({adjustment.proposed_volume_delta_pct:+d}%)."
            active_workout.description = f"{active_workout.description or ''}{note}".strip()
            active_workout.save(update_fields=["description"])
            changed_parts.append(f"training volume {adjustment.proposed_volume_delta_pct:+d}%")

    detail = ", ".join(changed_parts) if changed_parts else "coaching plan updated"
    create_notification(
        adjustment.member.user,
        category="workout",
        title="Coach Approved Plan Adjustment",
        message=f"Your trainer approved a weekly adaptation ({detail}).",
    )
    return adjustment
