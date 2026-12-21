"""Deterministic data behind the three vendor APIs. Tests and the mock server share it."""

import random
from datetime import date, timedelta

START = date(2026, 11, 1)
DAYS = 30


def ga4_sessions():
    rng = random.Random(7)
    rows = []
    for i in range(250):
        day = START + timedelta(days=i % DAYS)
        rows.append(
            {
                "date": day.isoformat(),
                "channel": rng.choice(["organic", "direct", "email", "paid"]),
                "sessions": rng.randint(5, 80),
            }
        )
    return rows


def infakt_invoices():
    rng = random.Random(11)
    rows = []
    for i in range(40):
        day = START + timedelta(days=rng.randint(0, DAYS - 1))
        zl = rng.randint(100, 9000)
        gr = rng.randint(0, 99)
        rows.append(
            {
                "number": f"FV/{i + 1:03d}/2026",
                "issued": day.isoformat(),
                "gross_amount": f"{zl},{gr:02d}",
            }
        )
    return rows


def gsc_queries():
    rng = random.Random(13)
    rows = []
    for d in range(DAYS):
        day = START + timedelta(days=d)
        for q in range(4):
            rows.append(
                {
                    "date": day.isoformat(),
                    "query": f"query {q}",
                    "clicks": rng.randint(0, 30),
                    "impressions": rng.randint(30, 400),
                }
            )
    return rows
