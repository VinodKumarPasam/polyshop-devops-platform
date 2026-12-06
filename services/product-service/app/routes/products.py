from typing import List, Optional
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from bson import ObjectId
import app.database as database

router = APIRouter(prefix="/api/products", tags=["Products"])

class ProductCreate(BaseModel):
    sku: str
    name: str
    description: str
    price: float = Field(..., gt=0)
    stock: int = Field(..., ge=0)
    category: str = "General"

class ReserveItem(BaseModel):
    product_id: str
    quantity: int = Field(..., gt=0)

class ReserveRequest(BaseModel):
    items: List[ReserveItem]

def format_product(doc: dict) -> dict:
    return {
        "id": str(doc["_id"]),
        "sku": doc.get("sku", ""),
        "name": doc.get("name", ""),
        "description": doc.get("description", ""),
        "price": doc.get("price", 0.0),
        "stock": doc.get("stock", 0),
        "category": doc.get("category", "General"),
    }

@router.get("", response_model=List[dict])
async def list_products(category: Optional[str] = None):
    query = {}
    if category:
        query["category"] = category
    
    cursor = database.db.products.find(query)
    products = []
    async for doc in cursor:
        products.append(format_product(doc))
    return products

@router.post("", status_code=status.HTTP_201_CREATED)
async def create_product(product: ProductCreate):
    new_doc = product.model_dump()
    result = await database.db.products.insert_one(new_doc)
    return {**product.model_dump(), "id": str(result.inserted_id)}

# Inter-Service Endpoint: Called by order-service over internal HTTPS
@router.post("/reserve", status_code=status.HTTP_200_OK)
async def reserve_inventory(request: ReserveRequest):
    """
    Validates and reserves inventory for an order.
    Atomic update in MongoDB prevents race conditions.
    """
    reserved_items = []
    for item in request.items:
        if not ObjectId.is_valid(item.product_id):
            raise HTTPException(status_code=400, detail=f"Invalid ID: {item.product_id}")
        
        # Atomically decrement stock if enough stock exists
        result = await database.db.products.find_one_and_update(
            {"_id": ObjectId(item.product_id), "stock": {"$gte": item.quantity}},
            {"$inc": {"stock": -item.quantity}},
            return_document=True,
        )
        if not result:
            raise HTTPException(
                status_code=409,
                detail=f"Insufficient inventory or product not found for ID: {item.product_id}"
            )
        reserved_items.append({
            "product_id": item.product_id,
            "sku": result.get("sku"),
            "remaining_stock": result.get("stock"),
        })
    
    return {
        "status": "reserved",
        "reserved_items": reserved_items,
    }

@router.get("/{product_id}", response_model=dict)
async def get_product(product_id: str):
    if not ObjectId.is_valid(product_id):
        raise HTTPException(status_code=400, detail="Invalid Product ID format")

    doc = await database.db.products.find_one({"_id": ObjectId(product_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Product not found")
    return format_product(doc)
