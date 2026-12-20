from django.core.management.base import BaseCommand

from accounts.services.adaptive_coach import run_weekly_coach_sweep


class Command(BaseCommand):
    help = "Run weekly adaptive AI coach comparison and notify members."

    def handle(self, *args, **options):
        summaries, proposals = run_weekly_coach_sweep()
        self.stdout.write(
            self.style.SUCCESS(
                f"Generated {len(summaries)} weekly summaries and {len(proposals)} trainer proposal(s)."
            )
        )
