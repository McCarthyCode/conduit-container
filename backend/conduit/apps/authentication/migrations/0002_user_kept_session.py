from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('authentication', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='kept_session',
            field=models.CharField(editable=False, max_length=40, null=True),
        ),
    ]
