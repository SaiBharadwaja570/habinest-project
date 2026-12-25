"""Configure actual trial-credit usage alerts from the standard billing export."""
import argparse
from datetime import date
from decimal import Decimal
import hashlib
import os
import re
import shutil
import subprocess

import requests


def configure(args):
    if not re.fullmatch(r"[a-z][a-z0-9-]+\.\w+\.gcp_billing_export_v1_\w+", args.table):
        raise ValueError("Supply a fully qualified standard billing export table")
    if not re.fullmatch(r"[\w .:/-]{1,180}", args.credit_id):
        raise ValueError("Invalid credit ID")
    if not args.amount.is_finite() or args.amount <= 0 or not re.fullmatch("[A-Z]{3}", args.currency):
        raise ValueError("Supply the original positive grant in billing currency")
    gcloud = shutil.which("gcloud.cmd" if os.name == "nt" else "gcloud")
    if not gcloud:
        raise SystemExit("Install Google Cloud CLI first")
    subprocess.run([gcloud, "services", "enable", "bigquery.googleapis.com",
                    "bigquerydatatransfer.googleapis.com", "monitoring.googleapis.com",
                    "--project", args.project], check=True)
    token = subprocess.check_output([gcloud, "auth", "print-access-token"], text=True).strip()
    session = requests.Session()
    session.headers.update({"Authorization": f"Bearer {token}", "x-goog-user-project": args.project})

    def api(method, url, **kwargs):
        res = session.request(method, url, timeout=60, **kwargs)
        if not res.ok:
            raise RuntimeError(f"Google API {res.status_code}: {res.text[:600]}")
        return res.json()

    def entries(url, key):
        page = {}
        while True:
            result = api("GET", url, params=page)
            yield from result.get(key, [])
            if not result.get("nextPageToken"):
                break
            page = {"pageToken": result["nextPageToken"]}

    # Return one row per crossed threshold. Adjustments appear as signed credit amounts.
    query = f"""
    WITH usage AS (
      SELECT -SUM(CAST(c.amount AS NUMERIC)) AS used
      FROM `{args.table}` AS bill, UNNEST(bill.credits) AS c
      WHERE c.type = 'PROMOTION' AND c.id = '{args.credit_id}'
        AND bill.currency = '{args.currency}'
        AND bill.usage_start_time >= TIMESTAMP('{args.start}')
    )
    SELECT threshold FROM usage, UNNEST([50, 90, 100]) AS threshold
    WHERE used * 100 >= NUMERIC '{args.amount}' * threshold
    """
    bq = f"https://bigquery.googleapis.com/bigquery/v2/projects/{args.project}"
    api("POST", f"{bq}/jobs", json={"configuration": {"dryRun": True,
        "query": {"query": query, "useLegacySql": False}},
        "jobReference": {"projectId": args.project, "location": args.location,
                         "jobId": "habinest_check_" + os.urandom(8).hex()}})
    monitor = f"https://monitoring.googleapis.com/v3/projects/{args.project}"
    channels = monitor + "/notificationChannels"
    channel = next((c for c in entries(channels, "notificationChannels")
                    if c["type"] == "email" and c["labels"]["email_address"] == args.email
                    and c.get("enabled", True)), None)
    if not channel:
        channel = api("POST", channels, json={"type": "email", "displayName": "Habinest billing",
                      "labels": {"email_address": args.email}})
    root = "https://bigquerydatatransfer.googleapis.com/v1"
    configs = f"{root}/projects/{args.project}/locations/{args.location}/transferConfigs"
    tag = hashlib.sha256((args.table + args.credit_id + str(args.start)).encode()).hexdigest()[:10]
    dataset = "habinest_credit_alerts_" + args.location.lower().replace("-", "_")
    dataset_url = f"{bq}/datasets/{dataset}"
    if session.get(dataset_url, timeout=30).status_code == 404:
        api("POST", f"{bq}/datasets", json={"location": args.location,
            "datasetReference": {"projectId": args.project, "datasetId": dataset}})
    else:
        api("GET", dataset_url)
    name = f"Habinest trial credit {tag}"
    config = next((c for c in entries(configs, "transferConfigs") if c["displayName"] == name), None)
    body = {"displayName": name, "dataSourceId": "scheduled_query", "schedule": "every 6 hours",
            "destinationDatasetId": dataset,
            "params": {"query": query, "destination_table_name_template": f"thresholds_{tag}",
                       "write_disposition": "WRITE_TRUNCATE"}}
    if config:
        config = api("PATCH", f"{root}/{config['name']}", params={"updateMask": "params,schedule"}, json=body)
    else:
        config = api("POST", configs, json=body)
    config_id = config["name"].split("/")[-1]
    policies = monitor + "/alertPolicies"
    existing = {p["displayName"]: p for p in entries(policies, "alertPolicies")}
    for idx, percent in enumerate((50, 90, 100)):
        title = f"{name} - {percent}% consumed"
        condition = {"displayName": title, "conditionThreshold": {
            "filter": ('resource.type="bigquery_dts_config" AND '
                       f'resource.labels.config_id="{config_id}" AND metric.type='
                       '"bigquerydatatransfer.googleapis.com/transfer_config/last_execution_job_rows"'),
            "comparison": "COMPARISON_GT", "thresholdValue": idx, "duration": "0s"}}
        body = {"displayName": title, "combiner": "OR", "conditions": [condition],
                "notificationChannels": [channel["name"]], "enabled": True}
        if title in existing:
            policy = existing[title]["name"]
            api("PATCH", f"https://monitoring.googleapis.com/v3/{policy}", json={**body, "name": policy})
        else:
            api("POST", policies, json=body)
    print(f"Configured 50%, 90%, and 100% policies for {args.email}. Check the first scheduled run.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("project", "location", "table", "credit-id", "currency", "email"):
        parser.add_argument("--" + field, required=True)
    parser.add_argument("--amount", required=True, type=Decimal)
    parser.add_argument("--start", required=True, type=date.fromisoformat)
    configure(parser.parse_args())

