from django.conf import settings
import django.core.validators
from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0020_announcement_notification"),
    ]

    operations = [
        migrations.AlterField(
            model_name="notification",
            name="category",
            field=models.CharField(
                choices=[
                    ("expiry_reminder", "Membership Expiry"),
                    ("membership_expired", "Membership Expired"),
                    ("payment", "Payment & Billing"),
                    ("workout", "Workout Plan"),
                    ("diet", "Diet Plan"),
                    ("trainer", "Trainer Assignment"),
                    ("booking", "Session Booking"),
                    ("chat", "Coach Message"),
                    ("announcement", "Announcement"),
                    ("system", "System"),
                ],
                default="system",
                max_length=30,
            ),
        ),
        migrations.CreateModel(
            name="GymSession",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=120)),
                (
                    "session_type",
                    models.CharField(
                        choices=[
                            ("group_class", "Group Class"),
                            ("personal_training", "1-on-1 Personal Training"),
                        ],
                        default="group_class",
                        max_length=25,
                    ),
                ),
                (
                    "category",
                    models.CharField(
                        choices=[
                            ("strength", "Strength"),
                            ("hiit", "HIIT"),
                            ("yoga", "Yoga"),
                            ("cardio", "Cardio & Spin"),
                            ("mobility", "Mobility"),
                            ("pt", "Personal Training"),
                        ],
                        default="strength",
                        max_length=30,
                    ),
                ),
                ("date", models.DateField(default=django.utils.timezone.localdate)),
                ("start_time", models.TimeField()),
                ("end_time", models.TimeField()),
                (
                    "capacity",
                    models.PositiveIntegerField(
                        default=12,
                        validators=[django.core.validators.MinValueValidator(1)],
                    ),
                ),
                ("location", models.CharField(blank=True, default="Main Gym Floor", max_length=80)),
                ("description", models.TextField(blank=True, default="")),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("scheduled", "Scheduled"),
                            ("completed", "Completed"),
                            ("cancelled", "Cancelled"),
                        ],
                        default="scheduled",
                        max_length=20,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "trainer",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="gym_sessions",
                        to="accounts.trainer",
                    ),
                ),
            ],
            options={
                "ordering": ["date", "start_time", "id"],
            },
        ),
        migrations.CreateModel(
            name="CoachMessage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("body", models.TextField()),
                ("is_read", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "member",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="coach_messages",
                        to="accounts.member",
                    ),
                ),
                (
                    "sender",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="sent_coach_messages",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "trainer",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="coach_messages",
                        to="accounts.trainer",
                    ),
                ),
            ],
            options={
                "ordering": ["created_at", "id"],
            },
        ),
        migrations.CreateModel(
            name="SessionBooking",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("booked", "Booked"),
                            ("attended", "Attended"),
                            ("cancelled", "Cancelled"),
                            ("no_show", "No Show"),
                        ],
                        default="booked",
                        max_length=20,
                    ),
                ),
                ("notes", models.TextField(blank=True, default="")),
                ("booked_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "member",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="session_bookings",
                        to="accounts.member",
                    ),
                ),
                (
                    "session",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="bookings",
                        to="accounts.gymsession",
                    ),
                ),
            ],
            options={
                "ordering": ["-booked_at", "-id"],
                "constraints": [
                    models.UniqueConstraint(
                        fields=("session", "member"),
                        name="unique_member_session_booking",
                    )
                ],
            },
        ),
    ]
