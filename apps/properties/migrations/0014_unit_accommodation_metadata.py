from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("properties", "0013_maintenance_activity_assignment"),
    ]

    operations = [
        migrations.AddField(
            model_name="unit",
            name="accommodation_type",
            field=models.CharField(
                blank=True,
                choices=[
                    ("single_room", "Single room"),
                    ("self_contained", "Self-contained"),
                    ("room_and_parlour", "Room and parlour"),
                    ("flat", "Flat / apartment"),
                    ("bungalow", "Bungalow"),
                    ("house", "House"),
                    ("shop", "Shop"),
                    ("office", "Office"),
                    ("warehouse", "Warehouse"),
                    ("other", "Other"),
                ],
                max_length=24,
            ),
        ),
        migrations.AddField(
            model_name="unit",
            name="bathroom_type",
            field=models.CharField(
                blank=True,
                choices=[("shared", "Shared bathroom"), ("private", "Private bathroom")],
                max_length=16,
            ),
        ),
    ]
