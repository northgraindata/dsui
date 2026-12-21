select
    cast(date as date) as day,
    query,
    cast(clicks as integer) as clicks,
    cast(impressions as integer) as impressions
from {{ source('raw', 'gsc_queries') }}
