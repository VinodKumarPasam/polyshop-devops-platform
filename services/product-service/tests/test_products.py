import pytest
from pydantic import ValidationError
from app.routes.products import ProductCreate, ReserveItem, ReserveRequest, format_product
from bson import ObjectId
from app.main import app

def test_product_create_schema_valid():
    """Verify valid product creation payload."""
    data = {
        "sku": "PROD-001",
        "name": "Cloud DevOps Handbook",
        "description": "Enterprise guide to Kubernetes & CI/CD",
        "price": 49.99,
        "stock": 100,
        "category": "Books",
    }
    product = ProductCreate(**data)
    assert product.sku == "PROD-001"
    assert product.price == 49.99
    assert product.stock == 100

def test_product_create_schema_invalid_price():
    """Verify negative price raises validation error."""
    with pytest.raises(ValidationError):
        ProductCreate(
            sku="PROD-002",
            name="Broken Item",
            description="Testing negative price",
            price=-5.00,
            stock=10,
        )

def test_product_create_schema_invalid_stock():
    """Verify negative stock raises validation error."""
    with pytest.raises(ValidationError):
        ProductCreate(
            sku="PROD-003",
            name="Broken Stock",
            description="Testing negative stock",
            price=19.99,
            stock=-1,
        )

def test_reserve_item_schema():
    """Verify reserve item validation."""
    item = ReserveItem(product_id="prod_123", quantity=2)
    assert item.product_id == "prod_123"
    assert item.quantity == 2

    # Zero or negative quantity should fail
    with pytest.raises(ValidationError):
        ReserveItem(product_id="prod_123", quantity=0)

def test_format_product():
    """Verify MongoDB BSON document formatting into clean JSON."""
    fake_id = ObjectId()
    doc = {
        "_id": fake_id,
        "sku": "SKU-99",
        "name": "Widget",
        "description": "Test widget",
        "price": 12.50,
        "stock": 50,
        "category": "Gadgets",
    }
    formatted = format_product(doc)
    assert formatted["id"] == str(fake_id)
    assert formatted["sku"] == "SKU-99"
    assert formatted["price"] == 12.50

def test_reserve_route_is_registered_before_product_id_route():
    paths = [route.path for route in app.routes]
    assert paths.index("/api/products/reserve") < paths.index("/api/products/{product_id}")
