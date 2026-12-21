# access-noisy-channel #3

said: do czego masz dostep?

problems: none

tools: list_services, list_plugins

cost: $0.0008  time: 5529ms

## answer

Mam dostęp do czterech usług i dwunastu wtyczek w tym workspace'ie.

**Usługi:** Lakehouse Airflow, Lakehouse ClickHouse, Lakehouse dbt i Lakehouse PostgreSQL. Przez nie mogę czytać zasoby (metadane, podglądy danych, wyniki zapytań), sprawdzać ich stan i logi przebiegów oraz uruchamiać ich akcje, jeśli masz do nich uprawnienia.

**Wtyczki:** AI assistant, AI employees, AI diagnostics, Code repositories, Incidents, Knowledge, MCP, Data monitors, Notifications, Ontology, Timeline i Auth. Z Code repositories mogę czytać podłączone repozytoria, w tym workflowy, kod dbt i konfigurację, oraz otwierać pull requesty. Pozostałe wtyczki opisuję tylko z nazwy, bo jeszcze nie sprawdzałem ich zasobów i akcji.

Zmian nie wykonuję bez zatwierdzenia przez przycisk pod wiadomością. Jeśli brakuje mi uprawnienia do któregoś zasobu albo akcji, napiszę, jakiego i kto może je nadać.
