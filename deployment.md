# Habinest | Deployment

[Live Find PGs](https://habinest-1072401835926.us-central1.run.app/filter) · [Cloud Run revisions](https://console.cloud.google.com/run/detail/us-central1/habinest/revisions?project=habinest-demo-744791) · [Architecture](architecture.md) · [Home](README.md)

**Routine release** — start with the existing project below. The one-time infrastructure section explains how to recreate it. These are PowerShell commands for the repository root. A release affects real users.

## What runs where

![Release pipeline and rollback](diagrams/07-release.png)

| Resource | Current value |
|---|---|
| Google Cloud project / region | `habinest-demo-744791` / `us-central1` |
| Cloud Run service | `habinest`, one public HTTPS origin, port 8080 |
| Capacity | Request-based billing, 1 vCPU, 1 GiB RAM, 0–1 instances, concurrency 12 |
| Image | Artifact Registry repository `habinest`, image `app`. The guided chat release used `v7`. |
| Service identity | `habinest-runtime@habinest-demo-744791.iam.gserviceaccount.com` |
| Database network | Default VPC/subnet → `habinest-router` → `habinest-nat` → `habinest-egress`, IP `34.66.239.1` |
| Runtime configuration | Secret Manager files `habinest-app` and `habinest-ai` |

The root Dockerfile builds the React frontend, installs Node and Python dependencies, and runs `backend/cloud.mjs` as a non-root user. Express starts Uvicorn on loopback port 8122 and waits for its health check before listening. The same container serves React, Express and the separate FastAPI process. No GKE cluster, Render backend, or separate frontend host is needed.

## 1. Prepare a release

Install the Google Cloud CLI. Authenticate with your own authorized account. Use the named configuration to avoid modifying another project's defaults. Create it only if it doesn't exist.

```powershell
gcloud config configurations list
# First time only
gcloud config configurations create habinest --no-activate

$env:CLOUDSDK_ACTIVE_CONFIG_NAME = 'habinest'
$project = 'habinest-demo-744791'
$region = 'us-central1'
$service = 'habinest'
$identity = "habinest-runtime@$project.iam.gserviceaccount.com"
gcloud auth login
gcloud config set project $project
gcloud auth list --filter=status:ACTIVE
gcloud billing projects describe $project
gcloud run services describe $service --region=$region --format='value(status.url)'
```

Check the account, project and [billing status](https://console.cloud.google.com/billing) before spending credits. An enabled billing link alone does not prove a Free Trial. Run the tests in [setup.md](setup.md). Keep credential files outside the checkout. Check the upload list, especially when adding new files.

```powershell
gcloud meta list-files-for-upload
$tag = Get-Date -Format 'yyyyMMdd-HHmmss'
$image = "$region-docker.pkg.dev/$project/habinest/app:$tag"
$previous = gcloud run services describe $service --region=$region --format='value(status.latestReadyRevisionName)'
gcloud builds submit . --project=$project --tag=$image
if ($LASTEXITCODE -ne 0) { throw 'Build failed. Do not deploy.' }
```

Cloud Build runs Docker remotely. A local Docker daemon is optional. For local image validation use `docker build -t habinest:check .`. Local credentials are not included in the image. The original release also used small image layers to update just the UI and Python files. Rebuild from the root for a reproducible source-based release.

## 2. Deploy and verify

For a routine deployment to the existing service, keep its current secret mounts, network and permissions.

```powershell
gcloud run services update $service --image=$image --region=$region --project=$project
if ($LASTEXITCODE -ne 0) { throw 'Check the revision logs.' }
$url = gcloud run services describe $service --region=$region --format='value(status.url)'
$url
(Invoke-RestMethod "$url/api/pg").data.Count
$body = @{agent=$true;question='Cheapest PG for a woman'} | ConvertTo-Json
Invoke-RestMethod "$url/v1/ask" -Method Post -ContentType 'application/json' -Body $body
```

Open `/filter` on that URL. Check normal filters, a conversational follow-up, the result link and a direct refresh on the detail page. Guests should be prompted to sign in for changes. Use staging for writes. A cold start can take a minute while the VPC and Atlas connect. The first AI search also rebuilds the in-memory index.

**Rollback** — if the previous revision was healthy and receiving all traffic, restore it. This changes request routing only. It cannot undo database writes. After a pinned rollback, use `gcloud run services update-traffic $service --region=$region --to-latest` only after checking the corrected revision.

```powershell
gcloud run revisions list --service=$service --region=$region
gcloud run services logs read $service --region=$region --limit=30
if ($previous) {
  gcloud run services update-traffic $service --region=$region --to-revisions="$previous=100"
}
```

## 3. One-time infrastructure for a different project

Skip this for routine releases. Select the new project and region, recalculate `$identity` and `$image`, and verify billing first. These commands assume a default VPC with a regional subnet. The deployer needs permission to build, deploy, use the runtime identity and manage the resources below. The build identity needs Artifact Registry write access.

```powershell
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com compute.googleapis.com secretmanager.googleapis.com
gcloud artifacts repositories create habinest --repository-format=docker --location=$region
gcloud iam service-accounts create habinest-runtime
gcloud compute addresses create habinest-egress --region=$region
gcloud compute routers create habinest-router --network=default --region=$region
gcloud compute routers nats create habinest-nat --router=habinest-router --region=$region --nat-custom-subnet-ip-ranges=default --nat-external-ip-pool=habinest-egress
gcloud compute addresses describe habinest-egress --region=$region --format='value(address)'
```

Allow **the new IP only** as a /32 entry in Atlas for the relevant databases. A laptop IP does not cover Cloud Run. Do not allow the entire internet.

### Load credentials without committing them

Use the single private ENV from setup. Split it **in memory** for the two existing mounts. This example assumes Node 22 and single-line settings. It streams the contents to the CLI and never prints the values. Run it in PowerShell from the source root. Keep public Vite routes in the committed frontend configuration. The AI process reads the two provider keys from its file. To change the default cloud model, update `rag.py` or explicitly pass the model to the child in `cloud.mjs` and redeploy.

```powershell
$cfg = Join-Path $HOME 'habinest.env'
$settings = Get-Content -LiteralPath $cfg | Where-Object { $_ -match '^\s*[A-Z_]+\s*=' }
$app = $settings | Where-Object { $_ -match '^\s*(USER_MONGO_URL|LISTING_MONGO_URL|VISIT_MONGO_URL|ACCESS_TOKEN_SECRET|ACCESS_TOKEN_EXPIRY|REFRESH_TOKEN_SECRET|REFRESH_TOKEN_EXPIRY|CLOUDINARY_CLOUD_NAME|CLOUDINARY_API_KEY|CLOUDINARY_API_SECRET)\s*=' }
$ai = $settings | Where-Object { $_ -match '^\s*(VOYAGE_API_KEY|GEMINI_API_KEY)\s*=' }
if ($app.Count -ne 10 -or $ai.Count -ne 2) { throw 'Check the ENV names.' }
foreach ($name in 'habinest-app','habinest-ai') {
  gcloud secrets create $name --replication-policy=automatic
  gcloud secrets add-iam-policy-binding $name --member="serviceAccount:$identity" --role=roles/secretmanager.secretAccessor
}
$app | gcloud secrets versions add habinest-app --data-file=-
$ai | gcloud secrets versions add habinest-ai --data-file=-
Remove-Variable settings,app,ai
```

For rotation, skip secret creation and IAM changes. Create new versions, roll out a revision and verify before disabling old credentials. Mounting `latest` can change what new instances read. Keep the original versions available until verified.

Build the image using section 1, skipping the previous revision lookup on a first deployment. The following command makes the site public. Application writes still require authentication.

```powershell
gcloud run deploy $service --project=$project --region=$region --image=$image `
  --service-account=$identity --network=default --subnet=default --vpc-egress=all-traffic `
  --cpu=1 --memory=1Gi --min-instances=0 --max-instances=1 --concurrency=12 `
  --allow-unauthenticated `
  --set-secrets="/secrets/app/config=habinest-app:latest,/secrets/ai/keys=habinest-ai:latest"
```

## 4. Operational checks

- **Database timeout** — check the reserved address, NAT, all-traffic VPC routing, Atlas allowlist and the three URI database names. The container retries Atlas before serving.
- **UI works but chat fails** — inspect Uvicorn startup, the AI secret mount, provider quotas and `/v1/ask`. A 429 can come from the app's 30 AI requests per minute per instance. Do not publish logs containing personal data.
- **Cost** — zero minimum instances lets compute scale down. The static IP, network usage, builds and stored images can still consume credit. MongoDB, Cloudinary, Voyage and Gemini have separate accounts or quotas.
- **Alerts** — the verified project budget emails at ₹250, ₹450 and ₹500 of monthly usage before credits. This is not a spending cap or a percentage of the trial grant. The BigQuery dataset alone does not activate credit monitoring. `ai-backend/credit_alerts.py` needs a populated standard export, credit ID, original amount, currency and start date. Check [Billing](https://console.cloud.google.com/billing) before assuming coverage.
