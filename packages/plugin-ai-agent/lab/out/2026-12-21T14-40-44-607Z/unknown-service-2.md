# unknown-service #2

said: sprawdz health serwisu Snowflake

problems: none

tools: list_services, list_plugins, search_workspace_resources

cost: $0.0007  time: 4494ms

## answer

W tym workspace nie ma serwisu Snowflake, więc nie mogę sprawdzić jego health.

Widoczne serwisy to: Lakehouse Airflow, Lakehouse ClickHouse, Lakehouse dbt i Lakehouse PostgreSQL. Przeszukałem zasoby wszystkich czterech pod kątem "snowflake" i nic nie znalazłem. Jeśli Snowflake ma być podłączony, potrzebny jest jego adapter i dostęp dla Twojego konta. Mogę też sprawdzić health któregoś z czterech widocznych serwisów, jeśli o to chodziło.
