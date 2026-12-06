import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings

client: AsyncIOMotorClient = None
db = None

async def init_database(max_retries: int = 10, delay_seconds: float = 2.0):
    """
    Connect to MongoDB with exponential backoff retry.
    Seeds initial catalog data if the collection is empty.
    """
    global client, db
    
    for attempt in range(1, max_retries + 1):
        try:
            print(f"[Database] Attempting connection ({attempt}/{max_retries}) to MongoDB at {settings.mongo_host}:{settings.mongo_port}...")
            client = AsyncIOMotorClient(
                settings.mongo_uri,
                serverSelectionTimeoutMS=4000,
                connectTimeoutMS=4000,
            )
            # Verify connection by issuing a ping
            await client.admin.command("ping")
            db = client[settings.mongo_db]
            print(f"[Database] Successfully connected to MongoDB database '{settings.mongo_db}'.")

            # Seed initial sample data if empty
            count = await db.products.count_documents({})
            if count == 0:
                print("[Database] Seeding initial product catalog...")
                initial_products = [
                    {
                        "sku": "DEVOPS-001",
                        "name": "DevOps Handbook: Second Edition",
                        "description": "How to Create World-Class Agility, Reliability, & Security in Technology Organizations",
                        "price": 39.99,
                        "stock": 50,
                        "category": "Books",
                    },
                    {
                        "sku": "K8S-002",
                        "name": "Kubernetes: Up and Running",
                        "description": "Dive into the Future of Infrastructure with containers and Kubernetes orchestration",
                        "price": 44.95,
                        "stock": 35,
                        "category": "Books",
                    },
                    {
                        "sku": "DOCKER-003",
                        "name": "Docker Deep Dive Masterclass",
                        "description": "Zero to Hero guide to containerization, multi-stage builds, and microservices",
                        "price": 29.50,
                        "stock": 100,
                        "category": "Courses",
                    },
                ]
                await db.products.insert_many(initial_products)
                print("[Database] Initial products seeded successfully.")
            return
        except Exception as e:
            print(f"[Database] Connection failed: {e}. Retrying in {delay_seconds}s...")
            if attempt == max_retries:
                raise RuntimeError(f"Could not connect to MongoDB after {max_retries} attempts.")
            await asyncio.sleep(delay_seconds)
            delay_seconds = min(delay_seconds * 1.5, 10.0)

async def check_db_health() -> dict:
    """Readiness probe ping check."""
    if client is None:
        raise RuntimeError("MongoDB client is not initialized")
    await client.admin.command("ping")
    return {"status": "connected", "database": settings.mongo_db}

async def close_database():
    """Graceful shutdown method."""
    global client
    if client:
        print("[Database] Closing MongoDB connection pool...")
        client.close()
