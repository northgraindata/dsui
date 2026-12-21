# access-noisy-channel #2

said: do czego masz dostep?

problems: none

tools: list_services, list_plugins

cost: $0.0007  time: 5429ms

## answer

Mam dostęp do czterech usług w tym workspace'ie i do dwunastu pluginów. Samych danych jeszcze nie czytałem, sprawdziłem tylko katalogi.

**Usługi:**
- **Lakehouse Airflow**: harmonogramy i uruchomienia DAG-ów, logi zadań.
- **Lakehouse ClickHouse**: zapytania i metadane tabel w ClickHouse.
- **Lakehouse dbt**: modele dbt, ich uruchomienia i wyniki.
- **Lakehouse PostgreSQL**: zapytania i metadane tabel w PostgreSQL.

**Pluginy:**
- **AI assistant** i **AI employees**: pomoc w pracy i zadania dla agentów AI.
- **AI diagnostics**: diagnostyka problemów w potokach.
- **Code repositories**: czytanie podłączonych repozytoriów kodu (dbt, Airflow, konfiguracja) i otwieranie pull requestów.
- **Incidents**: incydenty.
- **Knowledge**: baza wiedzy zespołu.
- **MCP**: zewnętrzne narzędzia przez MCP.
- **Data monitors**: monitory jakości danych.
- **Notifications**: powiadomienia.
- **Ontology**: słownik pojęć i definicji metryk.
- **Timeline**: oś czasu zdarzeń.
- **Auth**: uwierzytelnianie i uprawnienia.

Mogę też uruchamiać operacje, które usługi i pluginy udostępniają, ale zmiany idą przez zatwierdzenie pod wiadomością. Uprawnienia sprawdza system dla Twojego konta, więc jeśli coś zostanie odrzucone, napiszę, kogo poprosić o dostęp.
