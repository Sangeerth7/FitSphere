from django.utils import timezone

from accounts.models import MembershipEnrollment


def sync_expired_enrollments(member=None, today=None):
    """Transition active enrollments past their end_date to expired."""
    current_date = today or timezone.localdate()
    qs = MembershipEnrollment.objects.filter(
        status="active",
        end_date__lt=current_date,
    )
    if member is not None:
        qs = qs.filter(member=member)
    return qs.update(status="expired")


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
