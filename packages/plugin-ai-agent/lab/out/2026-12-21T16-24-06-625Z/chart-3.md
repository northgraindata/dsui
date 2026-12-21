# chart #3

said: pokaż wykres uruchomień pipeline'u z ostatnich 7 dni, udane i nieudane

problems: none

tools: list_services, list_plugins, search_workspace_resources, list_resources, query_resource, show_card

cost: $0.0015  time: 9777ms

## answer

Z ostatnich 7 dni (15–21 grudnia 2026) w Lakehouse Airflow zanotowano 84 uruchomienia: 74 udane i 10 nieudanych. Wykres z podziałem dziennym jest pod wiadomością.

Najwięcej błędów było 17 grudnia (4) i 21 grudnia (3). 19 grudnia były 2, a 15 grudnia 1. 16, 18 i 20 grudnia nie miały żadnej porażki.

Dane pochodzą z zasobu `runs` usługi Lakehouse Airflow. Nie sprawdzałem jeszcze przyczyn błędów w logach ani w kodzie. Jeśli chcesz, mogę to zrobić.
