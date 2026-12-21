# access-after-russian #1

said: do czego masz dostep?

problems: a tool result was cut off before the model saw it

tools: list_services, list_plugins(CUT)

cost: $0.0035  time: 4634ms

## answer

Mam dostęp do czterech usług w tym workspace: **Lakehouse Airflow**, **Lakehouse ClickHouse**, **Lakehouse dbt** i **Lakehouse PostgreSQL**. Mogę w nich czytać zasoby i metadane, sprawdzać stan i działanie usług, a przy wykonywalnych akcjach je uruchamiać, po zatwierdzeniu zmiany.

Z pluginów widzę **AI assistant**, **AI employees** i **AI diagnostics**. Odpowiedź z listy pluginów została ucięta, więc nie mam pełnego spisu. Nie sprawdzałem jeszcze, czy jest wśród nich repozytorium kodu, które pozwoliłoby czytać pliki dbt i DAG-i Airflow.
