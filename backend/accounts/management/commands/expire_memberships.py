from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.services.membership import sync_expired_enrollments


class Command(BaseCommand):
    help = "Mark active membership enrollments past their end_date as expired."

    def handle(self, *args, **options):
        today = timezone.localdate()
        updated = sync_expired_enrollments(today=today)
        self.stdout.write(
            self.style.SUCCESS(f"Expired {updated} membership enrollment(s) as of {today}.")
        )
