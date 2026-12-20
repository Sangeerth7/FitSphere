"""Member churn-risk scoring, inactive detection, birthday reminders, and outreach."""

from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone

from accounts.models import Attendance, Member, MembershipEnrollment, Payment
from accounts.services.notifications import create_notification


def _next_birthday(dob, today):
    """Return the next upcoming birthday date on or after `today`."""
    try:
        candidate = dob.replace(year=today.year)
    except ValueError:
        candidate = date(today.year, 2, 28)
    if candidate < today:
        try:
            candidate = dob.replace(year=today.year + 1)
        except ValueError:
            candidate = date(today.year + 1, 2, 28)
    return candidate


def build_retention_dashboard(inactive_days=14, birthday_days=14, anchor_date=None):
    """Score every member's churn risk and build inactive & birthday lists."""
    today = anchor_date or timezone.localdate()
    cutoff_14 = today - timedelta(days=13)
    cutoff_56 = today - timedelta(days=55)

    members = list(
        Member.objects.select_related("user", "assigned_trainer__user").order_by("user__username", "id")
    )

    att_rows = Attendance.objects.filter(status="present", date__lte=today).values_list("member_id", "date")
    last_visit_map = {}
    recent_14_map = {}
    baseline_42_map = {}
    for mid, att_date in att_rows:
        if mid not in last_visit_map or att_date > last_visit_map[mid]:
            last_visit_map[mid] = att_date
        if att_date >= cutoff_14:
            recent_14_map[mid] = recent_14_map.get(mid, 0) + 1
        elif att_date >= cutoff_56:
            baseline_42_map[mid] = baseline_42_map.get(mid, 0) + 1

    enroll_map = {}
    for en in MembershipEnrollment.objects.select_related("plan").order_by("member_id", "-end_date", "-id"):
        if en.member_id not in enroll_map:
            enroll_map[en.member_id] = en

    missed_map = {}
    for mid, status_val in Payment.objects.filter(status__in=["pending", "failed"]).values_list(
        "enrollment__member_id", "status"
    ):
        missed_map[mid] = missed_map.get(mid, 0) + 1

    paid_totals = dict(
        Payment.objects.filter(status="paid")
        .values("enrollment_id")
        .annotate(total=Sum("amount"))
        .values_list("enrollment_id", "total")
    )

    at_risk = []
    inactive_members = []
    upcoming_birthdays = []

    for m in members:
        mid = m.id
        recent_14 = recent_14_map.get(mid, 0)
        baseline_42 = baseline_42_map.get(mid, 0)
        usual_14 = round(baseline_42 / 3.0, 1)
        last_visit = last_visit_map.get(mid)
        days_since_visit = (today - last_visit).days if last_visit else max(0, (today - m.join_date).days)

        enrollment = enroll_map.get(mid)
        days_to_expiry = (enrollment.end_date - today).days if enrollment else None
        due_amount = Decimal("0.00")
        if enrollment:
            paid = Decimal(paid_totals.get(enrollment.id) or 0)
            due_amount = max(Decimal("0.00"), enrollment.total_amount - paid).quantize(Decimal("0.01"))
        missed_payments = missed_map.get(mid, 0)

        reasons = []
        att_pts = 0
        if usual_14 >= 1:
            ratio = recent_14 / usual_14
            if recent_14 == 0:
                att_pts = 45
                reasons.append(f"0 visits in 14d (usual {usual_14}/14d)")
            elif ratio < 0.5:
                att_pts = 30
                reasons.append(f"Attendance dropped to {recent_14} vs usual {usual_14}/14d")
            elif ratio < 0.75:
                att_pts = 15
                reasons.append("Slight attendance dip")
        elif recent_14 == 0 and days_since_visit >= 7:
            att_pts = 25
            reasons.append(f"No check-ins in {days_since_visit} days")

        exp_pts = 0
        if days_to_expiry is None or days_to_expiry <= 0:
            exp_pts = 30
            reasons.append("Membership expired or missing" if days_to_expiry is None else f"Expired {-days_to_expiry}d ago")
        elif days_to_expiry <= 7:
            exp_pts = 22
            reasons.append(f"Expires in {days_to_expiry} day(s)")
        elif days_to_expiry <= 14:
            exp_pts = 12
            reasons.append(f"Expires in {days_to_expiry} days")

        pay_pts = 0
        if missed_payments >= 2:
            pay_pts = 25
            reasons.append(f"{missed_payments} unpaid/failed invoices")
        elif missed_payments == 1 or due_amount > 0:
            pay_pts = 15
            reasons.append(f"Pending payment / due balance ({due_amount})")

        risk_score = min(100, att_pts + exp_pts + pay_pts)
        risk_level = "high" if risk_score >= 60 else ("medium" if risk_score >= 30 else "low")

        if m.is_active:
            at_risk.append({
                "member_id": mid,
                "username": m.user.username,
                "email": m.user.email,
                "phone": m.phone or "",
                "risk_score": risk_score,
                "risk_level": risk_level,
                "recent_14d": recent_14,
                "usual_14d": usual_14,
                "days_to_expiry": days_to_expiry,
                "missed_payments": missed_payments,
                "due_amount": str(due_amount),
                "last_visit_date": last_visit.isoformat() if last_visit else None,
                "days_since_visit": days_since_visit,
                "reasons": reasons,
            })

        if (not m.is_active) or (recent_14 == 0 and days_since_visit >= inactive_days):
            inactive_members.append({
                "member_id": mid,
                "username": m.user.username,
                "phone": m.phone or "",
                "is_active": m.is_active,
                "days_since_visit": days_since_visit,
                "last_visit_date": last_visit.isoformat() if last_visit else None,
                "enrollment_status": enrollment.status if enrollment else "none",
            })

        if m.is_active and m.date_of_birth:
            next_bday = _next_birthday(m.date_of_birth, today)
            days_until = (next_bday - today).days
            if 0 <= days_until <= birthday_days:
                upcoming_birthdays.append({
                    "member_id": mid,
                    "username": m.user.username,
                    "phone": m.phone or "",
                    "date_of_birth": m.date_of_birth.isoformat(),
                    "days_until": days_until,
                    "is_today": days_until == 0,
                    "turning_age": next_bday.year - m.date_of_birth.year,
                })

    at_risk.sort(key=lambda r: (-r["risk_score"], r["member_id"]))
    inactive_members.sort(key=lambda r: (-r["days_since_visit"], r["member_id"]))
    upcoming_birthdays.sort(key=lambda r: (r["days_until"], r["member_id"]))

    return {
        "as_of": today.isoformat(),
        "summary": {
            "total_active": sum(1 for m in members if m.is_active),
            "high_risk_count": sum(1 for r in at_risk if r["risk_level"] == "high"),
            "medium_risk_count": sum(1 for r in at_risk if r["risk_level"] == "medium"),
            "inactive_count": len(inactive_members),
            "birthdays_count": len(upcoming_birthdays),
        },
        "at_risk": at_risk,
        "inactive_members": inactive_members,
        "upcoming_birthdays": upcoming_birthdays,
    }


def send_retention_reminder(member, reminder_type="churn", custom_message="", anchor_date=None):
    """Send a deduplicated churn, inactive, or birthday notification to a member."""
    today = anchor_date or timezone.localdate()
    templates = {
        "churn": (
            "membership",
            "We Miss You at FitSphere",
            f"Hi {member.user.username}, your coach noticed a dip in check-ins or an upcoming renewal. Drop in this week or message your trainer!",
        ),
        "inactive": (
            "membership",
            "Time to Restart Your Routine",
            f"Hi {member.user.username}, it has been a while since your last check-in. Book a session or scan in at FitSphere today!",
        ),
        "birthday": (
            "general",
            "Happy Birthday from FitSphere!",
            f"Happy Birthday, {member.user.username}! Wishing you a strong, healthy year ahead from the FitSphere team.",
        ),
    }
    category, title, default_msg = templates.get(reminder_type, templates["churn"])
    message = custom_message.strip() or default_msg
    return create_notification(
        member.user,
        category=category,
        title=title,
        message=message,
        dedupe_key=f"retention:{reminder_type}:{member.id}:{today.isoformat()}",
    )
