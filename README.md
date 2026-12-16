# FortuneTeller

AI palm reading app. Users can:

- Use their live camera to capture their palm and receive a fortune reading
- Upload an existing palm photo for analysis
- Choose today, month, year or long term, or compare two palms

The architecture mirrors the RunForm project:

- `backend/` — FastAPI service, `/analyze-palm` and `/match-palm` with OpenAI interpretation
- `wechat/` — WeChat Mini Program using the same service
- `ios/FortuneTeller/` — SwiftUI app, live camera + photo upload, results view

## Quick Start

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:OPENAI_API_KEY = "sk-..."
uvicorn app.main:app --reload --port 8000
```

### iOS

Run `xcodegen generate` in `ios/`. Debug defaults to localhost for the simulator; Release uses Railway. Override `BACKEND_BASE_URL` at build time for devices or staging.

## Daily experience

The daily panel works offline, independently of AI photo readings. It selects a short reflection, lucky color and number from the local calendar date, nickname and focus. Career, relationships, wealth and personal growth are available in both clients. The nickname and focus stay on the device; clear the nickname by saving an empty value. Clearing reading history does not reset preferences.

iOS uses an optional repeating local notification. WeChat requests a recurring entry in the phone calendar; edit or delete it there. Declare calendar use in the WeChat privacy console before release. Neither reminder contains a photo or reading result.

Choose two saved readings in History to compare. Share previews are rendered locally from the title, summary and optional score, without attaching input photos or profile fields. Review the summary for personal information before sharing. Deleting history does not remove exported copies.

## Beta release gates

1. From the project root run `python -m pytest backend/tests -q` with both backend requirements installed, then `node --test wechat/tests/api.test.js wechat/tests/daily.test.js`. Require the macOS iOS build and run the FortuneTellerTests target as well.
2. Review [backend configuration](backend/README.md). Deploy the backend directory only after approval. Check `/health` for production and the intended invitation mode. Health alone does not test the provider. Use consented test images for a single reading and a match. Restore the previous Railway deployment on regressions.
3. Verify the public `WECHAT_VERIFY_FILE` path from `backend/app/main.py` returns HTTP 200 and the exact current platform challenge as plain text. Complete verification in WeChat, register HTTPS request and uploadFile domains, and declare camera, album and data processing in the [WeChat privacy console](https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/PrivacyAuthorize.html). The native authorization prompt is separate from AI upload consent. Confirm category eligibility and regional data transfer requirements before submission.
4. On a physical iPhone via TestFlight and a WeChat trial build with domain checks enabled, test camera and album permissions, denial, consent cancellation (no POST), invalid and valid invitations, all scopes, both match types, offline recovery, oversized images, and deletion after restart. Check English and Chinese on iOS. Record build, device, OS and result without photos or codes.
5. Before submission publish the privacy notice with operator contact and verified provider retention terms, link it in-app and in store metadata, and complete privacy disclosures. Provide review access privately. [Apple guidelines](https://developer.apple.com/app-store/review/guidelines/) 4.3(b) require meaningful differentiation for fortune telling; demonstrate it with actual features. Review 5.1.1 and 5.1.2 for data use and explicit third-party AI permission. A disclaimer alone does not guarantee approval.

6. Verify daily rollover, nickname reset and category changes offline. On both devices test reminder denial, scheduling and removal; compare two saved readings and preview a long summary before sharing. Check that neither original photo appears in the exported card.

### Data handling

Only submit photos with permission from everyone involved. Cancel before upload to decline each analysis. The server processes photos, language, reading options and, for matches, birth details. Uploads may use temporary files during the request. The app backend does not maintain a photo or reading database. It resizes photos, strips metadata and sends the resulting JPEGs and analysis context to OpenAI. `store=false` disables completion storage, not necessarily provider safety logs. Do not log request bodies, headers or responses. Verify hosting and provider retention separately before publishing a deletion timeline.

iOS saves results and thumbnails on demand until deleted in History. WeChat keeps up to 50 results plus latest-result caches; clear History to remove both. This does not delete original photos, device backups or third-party records. Revoke camera/album access in device settings. Establish a monitored privacy contact for provider deletion requests before launch.

## TestFlight From Windows (GitHub Actions)

If you develop on Windows, use the workflow `.github/workflows/ios-testflight.yml` to build and upload on GitHub's macOS runner.

### 1) One-time Apple setup

- Apple Developer membership is active.
- App ID exists for bundle id `ai.movenova.fortuneteller`.
- App Store Connect app exists for the same bundle id.
- Create an App Store provisioning profile named `FortuneTeller-Prod`.
- Prepare/export an Apple Distribution certificate as `.p12` (plus password).
- Create an App Store Connect API key (`.p8`, key id, issuer id).

### 2) GitHub Secrets required

Set these repository secrets exactly:

- `KEYCHAIN_PASSWORD`
- `ios_distribution_p12_base64`
- `IOS_CERTIFICATE_PASSWORD`
- `IOS_PROVISION_PROFILE`
- `APPLE_TEAM_ID`
- `APP_STORE_CONNECT_API_KEY`
- `APP_STORE_CONNECT_KEY_ID`
- `APP_STORE_CONNECT_ISSUER_ID`

### 3) Generate base64 values in PowerShell (Windows)

```powershell
# .p12 -> ios_distribution_p12_base64
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\distribution.p12"))

# .mobileprovision -> IOS_PROVISION_PROFILE
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\FortuneTeller-Prod.mobileprovision"))

# .p8 -> APP_STORE_CONNECT_API_KEY
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\AuthKey_XXXXXX.p8"))
```

### 4) Run upload

- In GitHub: Actions -> `iOS Production → TestFlight (Manual)` -> `Run workflow`.
- The workflow uses `github.run_number` as `CURRENT_PROJECT_VERSION` to keep each uploaded build number unique.

## API

### POST /analyze-palm

Multipart form:

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `image` | file | yes | JPEG/PNG of a single palm |
| `scope` | string | yes | `today`, `month`, `year` or `long_term` |
| `user_id` | string | no | Optional client-generated id |

Response:

```json
{
  "scope": "year",
  "summary": "string",
  "sections": [
    { "title": "Career", "text": "..." },
    { "title": "Relationships", "text": "..." },
    { "title": "Health", "text": "..." },
    { "title": "Wealth", "text": "..." }
  ],
  "advice": ["...", "..."],
  "disclaimer": "Entertainment only."
}
```

## Disclaimer

This app is for entertainment purposes only and does not provide medical, financial, or legal advice.
