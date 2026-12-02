from django.urls import path

from . import views
from . import stock_views

urlpatterns = [
    path("stock-counts/", stock_views.StockCountListCreateView.as_view(), name="inventory-stock-counts"),
    path("stock-counts/<uuid:pk>/post/", stock_views.StockCountPostView.as_view(), name="inventory-stock-count-post"),
    path("stock-movements/", stock_views.StockMovementListCreateView.as_view(), name="inventory-stock-movements"),
    path("stock-movements/<uuid:pk>/", stock_views.StockMovementDetailView.as_view(), name="inventory-stock-movement-detail"),
    path("stock-movements/<uuid:pk>/post/", stock_views.StockMovementPostView.as_view(), name="inventory-stock-movement-post"),
    path("stock-balances/", stock_views.StockBalanceView.as_view(), name="inventory-stock-balances"),
    path("stock-ledger/", stock_views.StockLedgerView.as_view(), name="inventory-stock-ledger"),
    path("reservations/", stock_views.StockReservationListCreateView.as_view(), name="inventory-stock-reservations"),
    path("reservations/<uuid:pk>/release/", stock_views.StockReservationReleaseView.as_view(), name="inventory-stock-reservation-release"),
    path("categories/", views.CategoryListView.as_view(), name="inventory-categories"),
    path("categories/<uuid:pk>/", views.CategoryDetailView.as_view(), name="inventory-category-detail"),
    path("items/", views.ItemListView.as_view(), name="inventory-items"),
    path("items/<uuid:pk>/", views.ItemDetailView.as_view(), name="inventory-item-detail"),
    path("units/", views.UnitListView.as_view(), name="inventory-units"),
    path("units/<uuid:pk>/", views.UnitDetailView.as_view(), name="inventory-unit-detail"),
    path("unit-conversions/", views.UnitConversionListView.as_view(), name="inventory-unit-conversions"),
    path("unit-conversions/<uuid:pk>/", views.UnitConversionDetailView.as_view(), name="inventory-unit-conversion-detail"),
    path("stores/", views.StoreListView.as_view(), name="inventory-stores"),
    path("stores/<uuid:pk>/", views.StoreDetailView.as_view(), name="inventory-store-detail"),
    path("stores/<uuid:store_id>/locations/", views.StoreLocationsView.as_view(), name="inventory-store-locations"),
    path("store-locations/<uuid:pk>/", views.StoreLocationDetailView.as_view(), name="inventory-store-location-detail"),
    path("stores/<uuid:store_id>/access/", views.StoreAccessListView.as_view(), name="inventory-store-access"),
    path("store-access/<uuid:pk>/", views.StoreAccessDetailView.as_view(), name="inventory-store-access-detail"),
]
