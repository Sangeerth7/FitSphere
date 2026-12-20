"""Badges, gym challenges, and session waitlist promotion helpers."""

from accounts.models import (
    Attendance,
    BadgeDefinition,
    ChallengeParticipant,
    MemberBadge,
    MemberGoal,
    SessionBooking,
)
from accounts.services.notifications import create_notification

SEED_BADGES = [
    ("first_checkin", "First Check-In", "Completed your first gym visit at FitSphere.", "zap", 1),
    ("visits_10", "10 Gym Visits", "Checked in 10 times — building a solid habit!", "calendar", 10),
    ("visits_30", "30-Visit Club", "Completed 30 gym sessions!", "award", 30),
    ("challenge_finisher", "Challenge Finisher", "Completed a gym-wide FitSphere challenge.", "trophy", 1),
    ("goal_crusher", "Goal Crusher", "Achieved one of your personal fitness targets.", "target", 1),
]


def seed_badges(BadgeModel=None):
    if BadgeModel is None:
        BadgeModel = BadgeDefinition
    created = 0
    for slug, title, desc, icon, threshold in SEED_BADGES:
        _, was_created = BadgeModel.objects.get_or_create(
            slug=slug,
            defaults={
                "title": title,
                "description": desc,
                "icon": icon,
                "threshold": threshold,
            },
        )
        if was_created:
            created += 1
    return created


def evaluate_member_badges(member):
    """Ensure badge catalog exists and award earned milestones to `member`."""
    if not BadgeDefinition.objects.exists():
        seed_badges()
    present_count = Attendance.objects.filter(member=member, status="present").count()
    completed_challenges = ChallengeParticipant.objects.filter(member=member, completed=True).count()
    completed_goals = MemberGoal.objects.filter(member=member, status="completed").count()

    checks = {
        "first_checkin": present_count >= 1,
        "visits_10": present_count >= 10,
        "visits_30": present_count >= 30,
        "challenge_finisher": completed_challenges >= 1,
        "goal_crusher": completed_goals >= 1,
    }
    newly_awarded = []
    for badge in BadgeDefinition.objects.all():
        if checks.get(badge.slug):
            _, created = MemberBadge.objects.get_or_create(member=member, badge=badge)
            if created:
                newly_awarded.append(badge)
                create_notification(
                    member.user,
                    category="general",
                    title=f"Badge Unlocked: {badge.title}",
                    message=badge.description,
                    dedupe_key=f"badge:{member.id}:{badge.slug}",
                )
    return newly_awarded


def promote_next_waitlisted(session):
    """If the session has an open spot, promote the earliest waitlisted member."""
    if session.status != "scheduled" or session.seats_left <= 0:
        return None
    next_wait = (
        SessionBooking.objects.select_related("member__user")
        .filter(session=session, status="waitlisted")
        .order_by("booked_at", "id")
        .first()
    )
    if next_wait is None:
        return None
    next_wait.status = "booked"
    next_wait.save(update_fields=["status", "updated_at"])
    create_notification(
        next_wait.member.user,
        category="booking",
        title="Waitlist Spot Confirmed!",
        message=f'A spot opened up — you are now booked for "{session.title}" on {session.date}!',
    )
    return next_wait
