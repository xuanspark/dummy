"""Backend entry point placeholder."""

from fastapi import FastAPI

app = FastAPI(title="Teach Studio Backend", version="0.1.0")


@app.get("/api/health")
async def health():
    return {"ok": True, "message": "后端结构已建立"}
