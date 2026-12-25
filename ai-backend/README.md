# Habinest AI backend

Python 3.11 FastAPI service for paying-guest listing search and source-linked answers. Express owns users, visits, bookmarks, ratings and listing mutations. This service reads the public `GET /api/pg` collection and returns paths compatible with the existing React `/:id` route.

## Run locally

From this directory with the Express server running, use PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
$env:LISTINGS_URL = 'http://localhost:8000/api/pg'
.\.venv\Scripts\python catalog.py
.\.venv\Scripts\python -m uvicorn main:app --port 18081
```

Open [API docs](http://localhost:18081/docs). Local mode ranks listing text by weighted word overlap and formats answers from the matching records. It works offline after indexing. Rerun the catalog command after listing changes. `GET /readyz` reports the loaded mode and count. Empty refreshes remove all listings. A failed import preserves the previous snapshot.

```powershell
$body = @{question='Triple sharing near Whitefield'; max_rent=6000; location='Whitefield'; limit=3} | ConvertTo-Json
Invoke-RestMethod http://localhost:18081/v1/ask -Method Post -ContentType application/json -Body $body
```

Use `/v1/search` for ranked records and `/v1/ask` for a cited answer. Pass hard constraints in `max_rent`, `sharing_type` and `location`. A question alone ranks candidates. Current listing fields support rent, address, sharing type, gender category and name. Vacancy requires confirmation with the owner.

## Google Cloud trial deployment

The GKE Autopilot configuration runs one API pod and a six-hour indexing job. Google Cloud Storage holds the index. Vertex AI embeds new or changed listings with 256-dimensional vectors and generates answers from the retrieved records. Exact cosine search in memory suits the small catalogue. A private ClusterIP service avoids an external load balancer. GKE Workload Identity grants the reader and writer separate storage roles. The index has no user profiles, bookmark history, visitor data, review text or contact details.

1. Sign in to Google Cloud, open Billing Overview, and confirm the project is linked to a **Free Trial** account. Billing admins can see the grant ID, currency, original value and start date in Billing → Credits. An unupgraded trial stops when credits or time run out. Running pods consume trial credit. [Google Free Trial](https://docs.cloud.google.com/free/docs/free-cloud-features) · [GKE pricing](https://cloud.google.com/kubernetes-engine/pricing)
2. In a new PowerShell session run `gcloud --configuration=habinest auth login` after creating the configuration with `gcloud config configurations create habinest --no-activate` (once). Set `$env:CLOUDSDK_ACTIVE_CONFIG_NAME='habinest'` and `gcloud config set project YOUR_PROJECT_ID`. Install the GKE authentication plugin with `gcloud components install gke-gcloud-auth-plugin`. Docker Desktop must be running.
3. Configure the credit export and alerts below. Then use PowerShell **7.3+** and run `.\deploy.ps1 -Project YOUR_PROJECT_ID -ListingsUrl http://localhost:8000/api/pg -ConfirmedFreeTrial`. The script builds and pushes the image to Artifact Registry, creates the regional cluster, seeds the index, waits for readiness and records a project-specific kubeconfig. For live refresh use a reachable HTTPS listings URL. A loopback URL seeds a filtered snapshot. Republish local edits by rerunning deployment or uploading an updated allowlisted `source.json` to the same bucket.
4. Run `kubectl -n habinest port-forward svc/habinest-ai 18082:80` using `$env:KUBECONFIG="$HOME/.kube/habinest-YOUR_PROJECT_ID"`. Open [cluster API docs](http://localhost:18082/docs) and test a query. In-cluster callers can use `http://habinest-ai.habinest.svc.cluster.local`. Use a trusted backend for clients outside the cluster. No browser-facing ingress is provisioned.

The deploying identity needs project API enablement, cluster administration, repository creation/push, bucket creation/IAM and project IAM binding permissions. The node service account needs the standard GKE node permissions and Artifact Registry read access for this repository. The deployment uses the project's default VPC. An organization with custom networking or restricted default node accounts may require explicit settings.

To release compute at the end of the trial, delete the dedicated cluster with `gcloud container clusters delete habinest-ai --region=us-central1 --project=YOUR_PROJECT_ID`. The bucket, images and billing monitor persist until removed separately.

## Credit-consumption email

Enable **standard usage cost export** under Cloud Billing → Billing export → BigQuery export, preferably at trial start, in a US or EU multi-region dataset. This billing-account action is performed in the console. Grant the scheduling identity access to read the export and run BigQuery queries in the target project. It also needs transfer-config and Monitoring channel/policy permissions. Once the table exists, run from the Python environment:

```powershell
python credit_alerts.py --project YOUR_PROJECT_ID --location US --table PROJECT.DATASET.gcp_billing_export_v1_ACCOUNT --credit-id GRANT_ID --amount ORIGINAL_AMOUNT --currency BILLING_CURRENCY --start YYYY-MM-DD --email saibharadwaja1000@gmail.com
```

The script validates the query, schedules a six-hour check, and attaches an email notification channel to three Monitoring policies at 50%, 90% and 100%. The query sums signed credit entries for this grant across the billing account, including adjustments. Use the currency and original grant shown in Billing. Confirm export coverage from the grant start and check the first successful scheduled run. Export lag and the six-hour schedule delay notifications. Trial shutdown can stop a same-project monitor before its final email. [Billing export schema](https://docs.cloud.google.com/billing/docs/how-to/export-data-bigquery-tables/detailed-usage) · [Scheduled query alerts](https://docs.cloud.google.com/bigquery/docs/create-alert-scheduled-query)

## AI opportunities in the existing app

| Habinest workflow | Application and available evidence |
| --- | --- |
| Home and filtered discovery | Implemented ranked search with explicit rent, locality and sharing constraints. |
| Single listing and shortlist comparison | Implemented answers with numbered source records and frontend listing paths. Supply up to eight public `listing_ids` from a detail page or shortlist and set `limit` to the desired count. |
| Map | Resolve user-described landmarks into candidate areas, then let the existing geometry and map calculate distance. |
| Bookmarks and profile | With authenticated access and consent, explain saved-listing similarities using saved IDs and preferences. |
| Ratings and comments | Summarize recurring themes with review counts, dates and links. Flag statements with little evidence. |
| Owner create/update forms | Suggest clearer listing copy from entered facts and flag inconsistent rent or sharing details before the owner saves. |
| Visit booking | Draft questions about unlisted details, or a visit checklist from the selected listing. The existing booking flow handles contact details and confirmation. |

## Verification

Run `python -m unittest test_service`. The tests exercise request validation, rent filtering, grounded responses, empty retrieval and source-field minimization.

