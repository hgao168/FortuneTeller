# FortuneTeller Backend

FastAPI service mirroring RunForm's analyzer pattern.

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:ENVIRONMENT = "demo"
uvicorn app.main:app --reload --port 8000
```

Test:

```powershell
curl -F "image=@palm.jpg" -F "scope=year" http://localhost:8000/analyze-palm
```

## Env vars

- `OPENAI_API_KEY` is required outside demo mode. Missing configuration, timeout or unusable provider output returns 503. Wait 30 seconds before a manual retry. Uploads are not replayed automatically.
- `FORTUNE_MODEL` (optional) — defaults to `gpt-4o-mini`
- `ENVIRONMENT` defaults to `production`. Only `demo` generates samples without sending images to OpenAI.
- `BETA_CODE_SHA256`: comma-separated lowercase SHA-256 hex digests of individual high-entropy ASCII invitations. Distribute a different random code per tester privately; remove its digest and redeploy to revoke. Clients send `X-Beta-Code` over HTTPS. Never distribute the server key.
- `API_KEY`: optional server-to-server `X-API-Key`. With only this configured, mobile uploads cannot authenticate. With neither access setting, both endpoints are public. Configure beta digests before opening a private beta.
- `ALLOWED_ORIGINS`: comma-separated browser origins, not a replacement for access controls.
