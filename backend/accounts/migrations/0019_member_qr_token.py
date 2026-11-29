import uuid

from django.db import migrations, models


def populate_member_qr_tokens(apps, schema_editor):
    Member = apps.get_model("accounts", "Member")
    for member in Member.objects.all().only("id", "qr_token"):
        member.qr_token = uuid.uuid4()
        member.save(update_fields=["qr_token"])


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0018_member_assigned_trainer_member_is_active_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="member",
            name="qr_token",
            field=models.UUIDField(editable=False, null=True, unique=True),
        ),
        migrations.RunPython(populate_member_qr_tokens, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="member",
            name="qr_token",
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
    ]
