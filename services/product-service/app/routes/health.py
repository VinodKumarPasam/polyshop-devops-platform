import time
from fastapi import APIRouter, Response, status
from app.database import check_db_health

router = APIRouter(prefix="/health", tags=["Health"])

START_TIME = time.time()

@router.get("/live", status_code=status.HTTP_200_OK)
async def liveness_probe():
    """
    Kubernetes Liveness Probe: Verifies Python Uvicorn event loop is responsive.
    """
    return {
        "status": "UP",
        "service": "product-service",
        "uptimeSeconds": int(time.time() - START_TIME),
    }

@router.get("/ready")
async def readiness_probe(response: Response):
    """
    Kubernetes Readiness Probe: Verifies MongoDB connectivity.
    """
    try:
        db_health = await check_db_health()
        return {
            "status": "READY",
            "checks": {
                "database": db_health,
            },
        }
    except Exception as e:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {
            "status": "NOT_READY",
            "checks": {
                "database": {
                    "status": "disconnected",
                    "error": str(e),
                },
            },
        }
