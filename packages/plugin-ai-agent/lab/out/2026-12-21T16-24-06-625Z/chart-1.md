# chart #1

said: pokaż wykres uruchomień pipeline'u z ostatnich 7 dni, udane i nieudane

problems: none

tools: list_services, list_plugins, search_workspace_resources, list_resources, query_resource, show_card

cost: $0.0029  time: 9701ms

## answer

Wykres jest pod odpowiedzią. Dane pochodzą z zasobu runs w usłudze Lakehouse Airflow i obejmują 7 dni od 15 do 21 grudnia 2026.

- Udane uruchomienia: 74 (łącznie)
- Nieudane uruchomienia: 10
- Najgorszy dzień: 17 grudnia, 4 nieudane przy 9 udanych
- Dni bez błędów: 16, 18 i 20 grudnia
- Ostatni dzień (21 grudnia): 3 nieudane przy 8 udanych

Nie sprawdzałem przyczyn błędów ani logów poszczególnych uruchomień. Mogę to zrobić, jeśli chcesz.
