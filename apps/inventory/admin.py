from django.contrib import admin

from .models import (
    InventoryItem, MaterialCategory, Store, StoreLocation, StoreUserAccess,
    UnitConversion, UnitOfMeasure,
)

admin.site.register(MaterialCategory)
admin.site.register(UnitOfMeasure)
admin.site.register(UnitConversion)
admin.site.register(InventoryItem)
admin.site.register(Store)
admin.site.register(StoreLocation)
admin.site.register(StoreUserAccess)
