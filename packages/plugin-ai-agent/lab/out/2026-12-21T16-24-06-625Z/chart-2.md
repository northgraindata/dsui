# chart #2

said: pokaż wykres uruchomień pipeline'u z ostatnich 7 dni, udane i nieudane

problems: none

tools: list_services, list_plugins, search_workspace_resources, list_resources, query_resource, show_card

cost: $0.0016  time: 10354ms

## answer

Z ostatnich 7 dni (15–21 grudnia) w Lakehouse Airflow było 74 udanych i 10 nieudanych uruchomień, czyli około 12% porażek. Wykres z podziałem na dni jest pod wiadomością.

Najwięcej błędów wystąpiło 17 grudnia (4 z 13) i 21 grudnia (3 z 11). 15 grudnia był jeden błąd, 19 grudnia dwa. 16, 18 i 20 grudnia nie było żadnej porażki.

Dane pochodzą z zasobu `runs` usługi Lakehouse Airflow. Pokazują liczby na dzień, bez nazw DAG-ów, więc nie widzę z nich, które pipeline'y padły. Jeśli chcesz, mogę to sprawdzić w logach albo w zdarzeniach.
