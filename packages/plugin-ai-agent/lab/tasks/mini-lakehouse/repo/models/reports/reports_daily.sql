-- One row per day: web sessions, search clicks and invoiced revenue.
select
    s.day,
    sum(s.sessions) as sessions,
    sum(g.clicks) as search_clicks,
    coalesce(max(i.revenue), 0) as revenue
from {{ ref('stg_ga4_sessions') }} s
left join {{ ref('stg_gsc_queries') }} g on g.day = s.day
left join (
    select day, sum(gross_amount) as revenue
    from {{ ref('stg_infakt_invoices') }}
    group by day
) i on i.day = s.day
group by s.day
