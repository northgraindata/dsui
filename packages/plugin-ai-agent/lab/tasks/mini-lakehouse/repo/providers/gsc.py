"""Google Search Console clicks and impressions by day and query."""

from datetime import datetime

from vendor_mock.api import request


def fetch():
    body = request("gsc", "/searchAnalytics/query", {}, {"startDate": "2026-11-01", "endDate": "2026-11-30"})
    rows = []
    for row in body["rows"]:
        rows.append({**row, "date": datetime.strptime(row["date"], "%d.%m.%Y").date().isoformat()})
    return rows
