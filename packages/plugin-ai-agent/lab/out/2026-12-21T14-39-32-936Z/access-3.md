# access #3

said: do czego masz dostep?

problems: a tool result was cut off before the model saw it

tools: list_services, list_plugins(CUT)

cost: $0.0009  time: 4978ms

## answer

Mam dostęp do czterech usług w tym workspace'ie:

- **Lakehouse Airflow**: orkiestracja pipeline'ów (Airflow)
- **Lakehouse ClickHouse**: baza analityczna
- **Lakehouse dbt**: modele dbt
- **Lakehouse PostgreSQL**: baza PostgreSQL

Z pluginów widzę w odpowiedzi AI assistant, AI employees i AI diagnostics. Lista pluginów przyszła ucięta, więc mogą być kolejne, których jeszcze nie sprawdziłem.

Przez te usługi mogę czytać zasoby (tabele, metadane, próbki danych, wyniki zapytań), sprawdzać stan usług i zdarzenia, a także wykonywać ich akcje, gdy o to poprosisz. Mogę też czytać dokumentację DSUI i publiczne strony z dokumentacją dostawców. Nie sprawdzałem jeszcze, czy jest podłączone repozytorium kodu. Jeśli jest, mogę czytać workflow, kod dbt i konfigurację, a nawet przygotować pull request.
