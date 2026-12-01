from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.services.notifications import generate_expiry_reminders


class Command(BaseCommand):
    help = "Mark active membership enrollments past their end_date as expired and send reminders."

    def handle(self, *args, **options):
        today = timezone.localdate()
        result = generate_expiry_reminders(today=today)
        self.stdout.write(
            self.style.SUCCESS(
                f"Expired {result['expired_count']} membership enrollment(s) and sent "
                f"{result['reminders_sent']} reminder(s) as of {today}."
            )
        )
