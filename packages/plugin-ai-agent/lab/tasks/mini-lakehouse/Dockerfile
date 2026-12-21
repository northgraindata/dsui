FROM python:3.12-slim
RUN pip install --no-cache-dir "dbt-core==1.9.*" "dbt-duckdb==1.9.*" duckdb \
 && apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
WORKDIR /work
