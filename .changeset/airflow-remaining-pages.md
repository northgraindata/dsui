---
"@northgraindata/dsui-adapter-airflow": minor
"@northgraindata/dsui-adapter-sdk": minor
---

Redesign Airflow's Home, Assets, asset, Connections, Variables, Pools and Activity pages.
Connection, variable and asset lists are searched and filtered across up to 5,000 records, and say so when there are more.
A variable's value is read only when asked for.
Activity filters that Airflow cannot apply cover the latest 1,000 events and say so; the event search no longer sends a parameter Airflow 3 does not have.
The SDK adds `CapacityCards`, `FailureCards`, `HourlyBars`, `Lineage` and `SummaryList`, new `records` column options for `Table`, and layout options for `TextInput` in forms.
