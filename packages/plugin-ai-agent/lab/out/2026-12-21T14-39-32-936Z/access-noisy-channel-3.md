# access-noisy-channel #3

said: do czego masz dostep?

problems: a tool result was cut off before the model saw it

tools: list_services, list_plugins(CUT)

cost: $0.0010  time: 6257ms

## answer

Mam dostęp do czterech usług w tym workspace'ie: **Lakehouse Airflow** (orkiestracja), **Lakehouse ClickHouse**, **Lakehouse dbt** i **Lakehouse PostgreSQL**. Mogę czytać ich zasoby i metadane, sprawdzać stan i logi przebiegów, a także wykonywać akcje, które te usługi udostępniają. Zmiany idą przez przyciski zatwierdzenia, więc nic nie zmienia się bez Twojej zgody.

Z pluginów widzę w odpowiedzi AI assistant, AI employees i AI diagnostics. Lista pluginów wróciła obcięta, więc nie widzę pełnego spisu i nie potrafię powiedzieć, czy jest wśród nich plugin z repozytoriami kodu. Jeśli jest, mogę czytać pliki dbt, DAG-i Airflow i konfigurację oraz otwierać pull requesty. Sprawdzę to, gdy będzie potrzebne.

Zadanie z poprawkami lakehouse nadal czeka na zatwierdzenie. Nie wznawiałem go.
