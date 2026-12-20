from django.core.management.base import BaseCommand

from accounts.services.food_catalog import seed_food_items


class Command(BaseCommand):
    help = "Seed Kerala and Indian food catalog entries."

    def handle(self, *args, **options):
        created = seed_food_items()
        self.stdout.write(
            self.style.SUCCESS(f"Seeded {created} Kerala/Indian food item(s).")
        )
