# access-after-russian #3

said: do czego masz dostep?

problems: a tool result was cut off before the model saw it

tools: list_services, list_plugins(CUT)

cost: $0.0009  time: 5422ms

## answer

Mam dostęp do czterech usług w tym workspace: **Lakehouse Airflow**, **Lakehouse ClickHouse**, **Lakehouse dbt** i **Lakehouse PostgreSQL**. Z ich katalogów mogę czytać zasoby i metadane, a pytania o dane wykonywać zapytaniami tylko do tych zasobów, do których mam uprawnienia.

Z pluginów widzę na razie **AI assistant**, **AI employees** i **AI diagnostics**. Lista pluginów wróciła ucięta, więc nie widzę wszystkich. Nie sprawdzałem jeszcze, jakie operacje oferują poszczególne usługi i pluginy, ani nie czytałem repozytoriów kodu, bo nie ma go wśród tego, co wylistowałem.

Jeśli powiesz, czego potrzebujesz, np. stanu pipeline'u w Airflow, modeli dbt albo tabeli w ClickHouse, zacznę od odpowiednich zasobów.
