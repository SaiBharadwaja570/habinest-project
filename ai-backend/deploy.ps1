# Run from PowerShell 7 after confirming Free Trial status in Billing Overview.
param(
    [Parameter(Mandatory)][string]$Project,
    [Parameter(Mandatory)][uri]$ListingsUrl,
    [Parameter(Mandatory)][switch]$ConfirmedFreeTrial,
    [string]$Region = 'us-central1',
    [string]$Model = 'gemini-3.1-flash-lite'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (!$ConfirmedFreeTrial -or ($ListingsUrl.Scheme -ne 'https' -and !$ListingsUrl.IsLoopback)) {
    throw 'Confirm Free Trial status and supply an HTTPS or loopback Habinest feed.'
}
# Verify the real feed before allocating resources.
$feed = Invoke-RestMethod $ListingsUrl -TimeoutSec 90
if (!$feed.success -or $feed.data -isnot [array]) { throw 'Invalid Habinest feed' }
$env:CLOUDSDK_CORE_PROJECT = $Project
$number = gcloud projects describe $Project --format='value(projectNumber)'
$billing = gcloud billing projects describe $Project --format='value(billingEnabled)'
if ($billing -ne 'True') { throw 'Link the trial billing account to this project first.' }
gcloud services enable container.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com storage.googleapis.com compute.googleapis.com
$bucket = "$Project-habinest-index"
$repo = 'habinest-ai'
$existingBuckets = gcloud storage buckets list --format='value(name)'
if ($bucket -notin @($existingBuckets)) {
    gcloud storage buckets create "gs://$bucket" --location=$Region --uniform-bucket-level-access --public-access-prevention
}
$remoteFeed = $ListingsUrl.AbsoluteUri
if ($ListingsUrl.IsLoopback) {
    # Cluster workloads can refresh embeddings from this allowlisted snapshot.
    $rows = @($feed.data | Select-Object _id,name,address,priceRange,sharingType,gender)
    $tempFile = New-TemporaryFile
    try {
        @{success=$true; data=$rows} | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8NoBOM $tempFile
        gcloud storage cp $tempFile.FullName "gs://$bucket/source.json"
    } finally { Remove-Item -LiteralPath $tempFile.FullName }
    $remoteFeed = ''
}
$repositories = gcloud artifacts repositories list --location=$Region --format='value(name.basename())'
if ($repo -notin @($repositories)) {
    gcloud artifacts repositories create $repo --repository-format=docker --location=$Region
}
$registry = "$Region-docker.pkg.dev"
gcloud auth configure-docker $registry --quiet
$image = "$registry/$Project/$repo/api:$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"
docker build --platform linux/amd64 -t $image $PSScriptRoot
docker push $image
$cluster = 'habinest-ai'
$clusters = gcloud container clusters list --region=$Region --format='value(name)'
if ($cluster -notin @($clusters)) {
    gcloud container clusters create-auto $cluster --region=$Region --release-channel=regular
}
$env:KUBECONFIG = Join-Path $HOME ".kube/habinest-$Project"
gcloud container clusters get-credentials $cluster --region=$Region
kubectl create namespace habinest --dry-run=client -o yaml | kubectl apply -f -
foreach ($role in @('reader','writer')) {
    $account = "habinest-$role"
    kubectl -n habinest create serviceaccount $account --dry-run=client -o yaml | kubectl apply -f -
    $member = "principal://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/$Project.svc.id.goog/subject/ns/habinest/sa/$account"
    $storageRole = if ($role -eq 'reader') {'roles/storage.objectViewer'} else {'roles/storage.objectUser'}
    gcloud storage buckets add-iam-policy-binding "gs://$bucket" --member=$member --role=$storageRole
    gcloud projects add-iam-policy-binding $Project --member=$member --role=roles/aiplatform.user --condition=None --quiet
}
kubectl -n habinest create configmap habinest-ai-settings --from-literal="INDEX_BUCKET=$bucket" --from-literal="GOOGLE_CLOUD_PROJECT=$Project" --from-literal="LISTINGS_URL=$remoteFeed" --from-literal="GEMINI_MODEL=$Model" --from-literal=VERTEX_LOCATION=global --dry-run=client -o yaml | kubectl apply -f -
(Get-Content "$PSScriptRoot/k8s/sync.yaml" -Raw).Replace('HABINEST_IMAGE',$image) | kubectl -n habinest apply -f -
$job = "index-$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"
kubectl -n habinest create job $job --from=cronjob/habinest-sync
kubectl -n habinest wait --for=condition=complete "job/$job" --timeout=30m
(Get-Content "$PSScriptRoot/k8s/api.yaml" -Raw).Replace('HABINEST_IMAGE',$image) | kubectl -n habinest apply -f -
kubectl -n habinest rollout status deployment/habinest-ai --timeout=10m
kubectl -n habinest get pods

