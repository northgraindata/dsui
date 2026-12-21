"""inFakt invoices."""

import os

from vendor_mock.api import request


def fetch():
    headers = {"X-Api-Key": os.environ.get("INFAKT_KEY", "lab-infakt-key")}
    return request("infakt", "/invoices.json", headers)["invoices"]
