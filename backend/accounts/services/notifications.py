from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone

from accounts.models import MembershipEnrollment, Notification
from accounts.services.membership import sync_expired_enrollments


def create_notification(recipient, *, title, message, category="system", dedupe_key=""):
    """Create a user notification once if an optional dedupe_key is provided."""
    if recipient is None or not recipient.is_active:
        return None
    if dedupe_key and Notification.objects.filter(
        recipient=recipient, dedupe_key=dedupe_key
    ).exists():
        return None
    return Notification.objects.create(
        recipient=recipient,
        category=category,
        title=title,
        message=message,
        dedupe_key=dedupe_key or "",
    )


def broadcast_announcement(announcement):
    """Fan out an Announcement to active users matching its audience."""
    User = get_user_model()
    qs = User.objects.filter(is_active=True)
    if announcement.audience == "members":
        qs = qs.filter(role="member")
    elif announcement.audience == "trainers":
        qs = qs.filter(role="trainer")

    recipients = list(qs.exclude(id=announcement.created_by_id))
    if not recipients:
        return 0

    rows = [
        Notification(
            recipient=user,
            category="announcement",
            title=announcement.title,
            message=announcement.message,
            dedupe_key=f"announcement-{announcement.id}",
        )
        for user in recipients
    ]
    Notification.objects.bulk_create(rows)
    return len(rows)


def generate_expiry_reminders(member=None, today=None):
    """Sync expired plans and send idempotent 7-day, 1-day, and expired alerts."""
    current_date = today or timezone.localdate()
    expired_count = sync_expired_enrollments(member=member, today=current_date)
    reminders_sent = 0

    active_qs = MembershipEnrollment.objects.select_related(
        "member__user", "plan"
    ).filter(
        status="active",
        member__is_active=True,
        end_date__gte=current_date,
        end_date__lte=current_date + timedelta(days=7),
    )
    if member is not None:
        active_qs = active_qs.filter(member=member)

    for enrollment in active_qs:
        days_left = (enrollment.end_date - current_date).days
        if days_left <= 1:
            when_text = "today" if days_left == 0 else "tomorrow"
            created = create_notification(
                enrollment.member.user,
                category="expiry_reminder",
                title="Membership Expiring Soon",
                message=(
                    f"Your {enrollment.plan.name} plan expires {when_text} "
                    f"({enrollment.end_date}). Renew in Membership to keep gym check-in active."
                ),
                dedupe_key=f"expiry-{enrollment.id}-1d",
            )
        else:
            created = create_notification(
                enrollment.member.user,
                category="expiry_reminder",
                title=f"Membership Expires in {days_left} Days",
                message=(
                    f"Your {enrollment.plan.name} membership ends on {enrollment.end_date}. "
                    "Renew anytime from your Membership tab."
                ),
                dedupe_key=f"expiry-{enrollment.id}-7d",
            )
        if created is not None:
            reminders_sent += 1

    expired_qs = MembershipEnrollment.objects.select_related(
        "member__user", "plan"
    ).filter(
        status="expired",
        member__is_active=True,
        end_date__gte=current_date - timedelta(days=7),
        end_date__lt=current_date,
    )
    if member is not None:
        expired_qs = expired_qs.filter(member=member)

    for enrollment in expired_qs:
        has_replacement = MembershipEnrollment.objects.filter(
            member=enrollment.member,
            status__in=("active", "pending_payment"),
        ).exists()
        if has_replacement:
            continue
        created = create_notification(
            enrollment.member.user,
            category="membership_expired",
            title="Membership Expired",
            message=(
                f"Your {enrollment.plan.name} plan expired on {enrollment.end_date}. "
                "Tap Renew Plan to restore gym check-in access."
            ),
            dedupe_key=f"expired-{enrollment.id}",
        )
        if created is not None:
            reminders_sent += 1

    return {"expired_count": expired_count, "reminders_sent": reminders_sent}
