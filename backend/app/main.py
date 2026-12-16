import hashlib
import hmac
import os
from typing import Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .analyzer import analyze_palm_image, analyze_palm_match
from .analyzer.core import ProviderUnavailable
from .schemas import MatchType, PalmMatchResponse, PalmReadingResponse, ReadingScope


ENVIRONMENT = os.getenv("ENVIRONMENT", "production")
API_KEY = os.getenv("API_KEY", "")
BETA_HASHES = {item.strip().lower() for item in os.getenv("BETA_CODE_SHA256", "").split(",") if item.strip()}
ALLOWED_ORIGINS = [item.strip() for item in os.getenv("ALLOWED_ORIGINS", "https://movenova.ai").split(",")]
ALLOWED_SCOPES = {"today", "month", "year", "long_term"}
ALLOWED_MATCH_TYPES = {"romantic", "friend"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB cap
WECHAT_VERIFY_FILE = "XVGiXzSjE2.txt"
WECHAT_VERIFY_TOKEN = "92b2c27998bd85e4e1cf9b7d9d24bf06"


app = FastAPI(title="FortuneTeller API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root() -> dict:
    return {
        "service": "FortuneTeller API",
        "status": "ok",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/apple-touch-icon.png")
async def apple_touch_icon() -> Response:
    # Browsers may request this automatically; return 204 to reduce noisy 404 logs.
    return Response(status_code=204)


@app.get(f"/{WECHAT_VERIFY_FILE}")
async def wechat_verify_file() -> Response:
    # Domain verification endpoint required by WeChat platform.
    return Response(content=WECHAT_VERIFY_TOKEN, media_type="text/plain")


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "env": ENVIRONMENT, "invitation_required": bool(BETA_HASHES)}


async def verify_api_key(
    x_api_key: str | None = Header(None), x_beta_code: str | None = Header(None)
) -> None:
    if not API_KEY and not BETA_HASHES:
        return
    if API_KEY and x_api_key and hmac.compare_digest(x_api_key.encode(), API_KEY.encode()):
        return
    if x_beta_code and hashlib.sha256(x_beta_code.encode()).hexdigest() in BETA_HASHES:
        return
    raise HTTPException(status_code=401, detail="A valid invitation code is required.")


async def read_image(image: UploadFile) -> bytes:
    if image.content_type not in (None, "application/octet-stream", "image/jpeg", "image/png"):
        raise HTTPException(status_code=400, detail="Please use a JPEG or PNG image.")
    payload = await image.read(MAX_IMAGE_BYTES + 1)
    if len(payload) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 8 MB each)")
    return payload


@app.post("/analyze-palm", response_model=PalmReadingResponse)
async def analyze_palm(
    image: UploadFile = File(...),
    scope: str = Form(...),
    language: Optional[str] = Form(None),
    user_id: Optional[str] = Form(None),
    _api_key: None = Depends(verify_api_key),
) -> PalmReadingResponse:
    if scope not in ALLOWED_SCOPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid scope '{scope}'. Must be one of: {sorted(ALLOWED_SCOPES)}",
        )

    payload = await read_image(image)

    try:
        return await analyze_palm_image(payload, scope, language)  # type: ignore[arg-type]
    except ProviderUnavailable as exc:
        raise HTTPException(503, "Analysis unavailable. Please try again later.", headers={"Retry-After": "30"}) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail="Analysis failed. Please try again.") from exc


@app.post("/match-palm", response_model=PalmMatchResponse)
async def match_palm(
    image_a: UploadFile = File(...),
    image_b: UploadFile = File(...),
    match_type: str = Form(...),
    language: Optional[str] = Form(None),
    person_a_birth: str = Form(...),
    person_b_birth: str = Form(...),
    _api_key: None = Depends(verify_api_key),
) -> PalmMatchResponse:
    if match_type not in ALLOWED_MATCH_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid match_type '{match_type}'. Must be one of: {sorted(ALLOWED_MATCH_TYPES)}",
        )

    if not person_a_birth.strip() or not person_b_birth.strip():
        raise HTTPException(status_code=400, detail="Both person birth datetime values are required")

    payload_a = await read_image(image_a)
    payload_b = await read_image(image_b)

    try:
        return await analyze_palm_match(
            payload_a,
            payload_b,
            match_type,  # type: ignore[arg-type]
            person_a_birth,
            person_b_birth,
            language,
        )
    except ProviderUnavailable as exc:
        raise HTTPException(503, "Analysis unavailable. Please try again later.", headers={"Retry-After": "30"}) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail="Match analysis failed. Please try again.") from exc
