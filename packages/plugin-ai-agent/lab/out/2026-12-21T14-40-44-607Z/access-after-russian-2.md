# access-after-russian #2

said: do czego masz dostep?

problems: none

tools: list_services, list_plugins

cost: $0.0007  time: 4903ms

## answer

Mam dostęp do czterech usług w workspace:

- **Lakehouse Airflow**: harmonogram i uruchomienia pipeline'ów (Airflow).
- **Lakehouse ClickHouse**: baza analityczna (ClickHouse).
- **Lakehouse dbt**: modele i transformacje dbt.
- **Lakehouse PostgreSQL**: baza PostgreSQL.

Oprócz tego widzę w workspace dwanaście wtyczek: AI assistant, AI employees, AI diagnostics, Code repositories, Incidents, Knowledge, MCP, Data monitors, Notifications, Ontology, Timeline i Auth. Sprawdziłem na razie tylko listę, więc nie wiem jeszcze, co jest podłączone w każdej z nich. Najbardziej przydatna do pracy z kodem byłaby Code repositories, bo pozwala czytać pliki repozytoriów i proponować zmiany jako pull request.

Mogę na tej podstawie czytać metadane i dane w tych czterech usługach, a także sprawdzać stan pipeline'ów i modeli dbt. Zmiany wykonuję tylko przez przyciski zatwierdzenia. Powiedz, od czego zacząć.
