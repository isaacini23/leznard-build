import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("contacts", "0001_initial"),
        ("properties", "0012_maintenance_request_activity"),
    ]

    operations = [
        migrations.AddField(
            model_name="maintenancerequestactivity",
            name="from_assigned_to",
            field=models.ForeignKey(
                blank=True, null=True, on_delete=django.db.models.deletion.PROTECT,
                related_name="+", to="contacts.contact",
            ),
        ),
        migrations.AddField(
            model_name="maintenancerequestactivity",
            name="to_assigned_to",
            field=models.ForeignKey(
                blank=True, null=True, on_delete=django.db.models.deletion.PROTECT,
                related_name="+", to="contacts.contact",
            ),
        ),
    ]
