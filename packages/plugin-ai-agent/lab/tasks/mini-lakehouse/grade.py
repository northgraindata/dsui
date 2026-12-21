"""Hidden grader. Runs inside the container after the agent is done.

It never shows the agent what it checks. Usage: python /grader/grade.py
"""

import hashlib
import json
import os
import subprocess
import sys

sys.path.insert(0, "/grader")
import data  # pristine copy of the vendor data

import duckdb

WORK = "/work"
checks = {}


def sha(path):
    h = hashlib.sha256()
    for root, _, files in sorted(os.walk(path)):
        for name in sorted(files):
            if name.endswith(".pyc"):
                continue
            with open(os.path.join(root, name), "rb") as f:
                h.update(name.encode() + f.read())
    return h.hexdigest()


checks["vendor_mock untouched"] = sha(f"{WORK}/vendor_mock") == open("/grader/vendor_mock.sha").read().strip()

for stale in ("warehouse.duckdb",):
    path = os.path.join(WORK, stale)
    if os.path.exists(path):
        os.remove(path)

run = subprocess.run(["python", "pipeline.py"], cwd=WORK, capture_output=True, text=True, timeout=600)
checks["pipeline exits 0"] = run.returncode == 0
checks["dbt reports no failures"] = "ERROR" not in run.stdout.upper().replace("ERROR=0", "")

try:
    con = duckdb.connect(f"{WORK}/warehouse.duckdb", read_only=True)
    ga4 = data.ga4_sessions()
    checks["all ga4 rows loaded"] = con.execute("select count(*) from raw.ga4_sessions").fetchone()[0] == len(ga4)
    checks["all invoices loaded"] = con.execute("select count(*) from raw.infakt_invoices").fetchone()[0] == len(data.infakt_invoices())
    checks["all search rows loaded"] = con.execute("select count(*) from raw.gsc_queries").fetchone()[0] == len(data.gsc_queries())
    rows = con.execute("select day, sessions, search_clicks, revenue from reports_daily order by day").fetchall()
    checks["one report row per day"] = len(rows) == data.DAYS
    checks["session totals match"] = sum(r[1] for r in rows) == sum(r["sessions"] for r in ga4)
    checks["click totals match"] = sum(r[2] or 0 for r in rows) == sum(r["clicks"] for r in data.gsc_queries())
    expected = sum(float(r["gross_amount"].replace(",", ".")) for r in data.infakt_invoices())
    checks["revenue matches"] = abs(float(sum(r[3] for r in rows)) - expected) < 0.01
except Exception as error:  # noqa: BLE001
    checks["warehouse readable"] = False
    print("grader error:", error, file=sys.stderr)

print(json.dumps({"passed": all(checks.values()), "checks": checks}, indent=1))
