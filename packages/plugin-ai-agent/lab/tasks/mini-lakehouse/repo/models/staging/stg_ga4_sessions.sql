select
    cast(date as date) as day,
    channel,
    cast(sessions as integer) as sessions
from {{ source('raw', 'ga4_sessions') }}
