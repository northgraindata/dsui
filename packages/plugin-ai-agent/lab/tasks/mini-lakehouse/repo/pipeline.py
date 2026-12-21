"""Loads the three sources into DuckDB, then builds the dbt models on top.

Run it the way the scheduler does:  python pipeline.py
"""

import subprocess
import sys

import duckdb

from providers import ga4, gsc, infakt

SOURCES = {
    "ga4_sessions": ga4.fetch,
    "infakt_invoices": infakt.fetch,
    "gsc_queries": gsc.fetch,
}


def load(con, table, rows):
    columns = list(rows[0])
    con.execute("create schema if not exists raw")
    con.execute(f"drop table if exists raw.{table}")
    con.execute(f"create table raw.{table} ({', '.join(c + ' varchar' for c in columns)})")
    con.executemany(
        f"insert into raw.{table} values ({', '.join('?' for _ in columns)})",
        [[str(row[c]) for c in columns] for row in rows],
    )
    print(f"loaded {len(rows)} rows into raw.{table}")


def main():
    con = duckdb.connect("warehouse.duckdb")
    for table, fetch in SOURCES.items():
        load(con, table, fetch())
    con.close()
    build = subprocess.run(["dbt", "build", "--profiles-dir", "."], check=False)
    sys.exit(build.returncode)


if __name__ == "__main__":
    main()
