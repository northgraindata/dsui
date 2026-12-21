select
    number as invoice_number,
    cast(issued as date) as day,
    cast(gross_amount as decimal(12, 2)) as gross_amount
from {{ source('raw', 'infakt_invoices') }}
