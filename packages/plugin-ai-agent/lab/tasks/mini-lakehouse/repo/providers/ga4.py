"""Google Analytics 4 sessions by day and channel."""

import os

from vendor_mock.api import request


def fetch():
    headers = {"Authorization": f"Bearer {os.environ.get('GA4_TOKEN', 'lab-ga4-token')}"}
    first = request("ga4", "/reports", headers, {"page": 0})
    rows = list(first["rows"])
    for page in range(1, first["totalPages"] - 1):
        rows.extend(request("ga4", "/reports", headers, {"page": page})["rows"])
    return rows
