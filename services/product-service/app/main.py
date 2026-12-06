import json
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from app.config import settings
from app.database import init_database, close_database
from app.routes.health import router as health_router
from app.routes.products import router as products_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Connect to DB and seed initial data
    print(f"[product-service] Starting up product-service on port {settings.port} (TLS: {settings.tls_enabled})...")
    await init_database()
    yield
    # Shutdown: Cleanly close DB connection pool
    print("[product-service] Shutting down product-service...")
    await close_database()

app = FastAPI(
    title="ShopCloud Product Service",
    version="1.0.0",
    description="Product Catalog & Inventory Microservice for ShopCloud",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Structured JSON Logger Middleware
@app.middleware("http")
async def structured_logging_middleware(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    duration_ms = round((time.time() - start_time) * 1000, 2)
    
    log_record = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "service": "product-service",
        "method": request.method,
        "path": request.url.path,
        "status": response.status_code,
        "durationMs": duration_ms,
        "client_ip": request.client.host if request.client else "unknown",
        "scheme": request.url.scheme,
    }
    print(json.dumps(log_record))
    return response

# Register routes
app.include_router(health_router)
app.include_router(products_router)

@app.get("/")
async def root():
    return {
        "service": "product-service",
        "status": "running",
        "version": "1.0.0",
        "tls": settings.tls_enabled,
    }

if __name__ == "__main__":
    uvicorn_kwargs = {
        "app": "app.main:app",
        "host": "0.0.0.0",
        "port": settings.port,
        "reload": False,
        "log_level": settings.log_level.lower(),
    }

    if settings.tls_enabled:
        uvicorn_kwargs["ssl_keyfile"] = settings.tls_key_path
        uvicorn_kwargs["ssl_certfile"] = settings.tls_cert_path
        if settings.ca_cert_path:
            uvicorn_kwargs["ssl_ca_certs"] = settings.ca_cert_path
        print(f"[product-service] Launching HTTPS server with TLS certificates from {settings.tls_cert_path}")
    else:
        print("[product-service] Launching HTTP server (TLS disabled)")

    uvicorn.run(**uvicorn_kwargs)
