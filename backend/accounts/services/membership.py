from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from accounts.models import MembershipEnrollment


def _unfreeze_record(enrollment, end_freeze_date):
    """Restore a frozen enrollment to active and extend end_date by frozen days."""
    if enrollment.frozen_from and end_freeze_date >= enrollment.frozen_from:
        frozen_days = (end_freeze_date - enrollment.frozen_from).days + 1
        enrollment.end_date = enrollment.end_date + timedelta(days=frozen_days)
    enrollment.status = "active"
    enrollment.frozen_from = None
    enrollment.frozen_until = None
    enrollment.freeze_reason = ""
    enrollment.save(update_fields=["end_date", "status", "frozen_from", "frozen_until", "freeze_reason"])
    return enrollment


def sync_expired_enrollments(member=None, today=None):
    """Auto-resume expired fixed-date freezes and expire overdue active enrollments."""
    current_date = today or timezone.localdate()

    ended_freezes = MembershipEnrollment.objects.filter(
        status="frozen",
        frozen_until__isnull=False,
        frozen_until__lt=current_date,
    )
    if member is not None:
        ended_freezes = ended_freezes.filter(member=member)
    for enrollment in ended_freezes:
        _unfreeze_record(enrollment, enrollment.frozen_until)

    qs = MembershipEnrollment.objects.filter(
        status="active",
        end_date__lt=current_date,
    )
    if member is not None:
        qs = qs.filter(member=member)
    return qs.update(status="expired")


def get_frozen_enrollment(member, today=None):
    """Return currently active freeze record if the member is frozen today."""
    current_date = today or timezone.localdate()
    sync_expired_enrollments(member=member, today=current_date)
    return (
        member.enrollments.filter(status="frozen")
        .filter(Q(frozen_from__isnull=True) | Q(frozen_from__lte=current_date))
        .select_related("plan")
        .order_by("-created_at")
        .first()
    )


def get_active_enrollment(member, today=None):
    """Sync expired rows and return the member's currently valid active enrollment, if any."""
    current_date = today or timezone.localdate()
    sync_expired_enrollments(member=member, today=current_date)
    return (
        member.enrollments.filter(
            status="active",
            start_date__lte=current_date,
            end_date__gte=current_date,
        )
        .select_related("plan")
        .order_by("-end_date")
        .first()
    )


def freeze_enrollment(enrollment, frozen_from=None, frozen_until=None, reason=""):
    """Freeze an active enrollment (fixed-date or open-ended)."""
    start_dt = frozen_from or timezone.localdate()
    enrollment.status = "frozen"
    enrollment.frozen_from = start_dt
    enrollment.frozen_until = frozen_until
    enrollment.freeze_reason = (reason or "").strip()[:200]
    enrollment.save(update_fields=["status", "frozen_from", "frozen_until", "freeze_reason"])
    return enrollment


def unfreeze_enrollment(enrollment, today=None):
    """Manually unfreeze an enrollment and extend its validity."""
    current_date = today or timezone.localdate()
    end_freeze_date = enrollment.frozen_until if (enrollment.frozen_until and enrollment.frozen_until < current_date) else current_date
    return _unfreeze_record(enrollment, end_freeze_date)
