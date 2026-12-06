from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from api.usage.quota import QuotaUnavailable

from api.routes.chat import router as chat_router
from api.routes.health import router as health_router
from api.routes.profile import router as profile_router

app = FastAPI(title="AI Portfolio API")
app.include_router(health_router)
app.include_router(chat_router)
app.include_router(profile_router)

@app.exception_handler(QuotaUnavailable)
async def quota_storage_unavailable(request: Request, error: QuotaUnavailable):
    return JSONResponse(status_code=503, content={
        "detail": {"error": "AI_UNAVAILABLE", "message": "Chat is temporarily unavailable."}
    })
