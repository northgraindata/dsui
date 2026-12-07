/*
 * A dashboard as Shaper evaluates it: the filter bar its SQL declares, then one
 * widget for each query. `shows` decides which queries the SQL still holds.
 */
import { Button, Select } from "@northgraindata/dsui-ui";
import { type ReactNode, useState } from "react";
import { Glyph } from "../shared/glyphs";
import {
  channels,
  countries,
  defaultFilters,
  type Filters,
  filtered,
  quartiles,
  sum,
  totals,
} from "./orders";
import { copy } from "./parts";
import {
  Bars,
  BoxPlot,
  Donut,
  Gauge,
  Legend,
  Lines,
  Nothing,
  Trend,
  Value,
  Widget,
} from "./widgets";

const download = (name: string) =>
  void import("@northgraindata/dsui-ui").then(({ notify }) =>
    notify.success(`${name}: download started (prototype)`),
  );

function FilterBar({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const changed = JSON.stringify(filters) !== JSON.stringify(defaultFilters);
  return (
    <div className="sx-filters">
      <div className="sx-filter">
        <span>Country</span>
        <Select
          ariaLabel="Country"
          value={filters.country || "*"}
          onValueChange={(next) =>
            onChange({ ...filters, country: next === "*" ? "" : next })
          }
          options={[
            { value: "*", label: "All countries" },
            ...countries.map((value) => ({ value, label: value })),
          ]}
        />
      </div>
      <fieldset className="sx-filter sx-multi">
        <legend>Channels</legend>
        <div>
          {channels.map((channel) => {
            const on = filters.channels.includes(channel);
            return (
              <button
                type="button"
                key={channel}
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    ...filters,
                    channels: channels.filter((item) =>
                      item === channel ? !on : filters.channels.includes(item),
                    ),
                  })
                }
              >
                {on ? <Glyph name="check" size={12} /> : null}
                {channel}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="sx-filter sx-range">
        <legend>Period</legend>
        <div>
          <input
            type="date"
            aria-label="From"
            value={filters.from}
            max={filters.to}
            onChange={(event) =>
              onChange({ ...filters, from: event.target.value })
            }
          />
          <span>to</span>
          <input
            type="date"
            aria-label="To"
            value={filters.to}
            min={filters.from}
            onChange={(event) =>
              onChange({ ...filters, to: event.target.value })
            }
          />
        </div>
      </fieldset>
      <label className="sx-filter">
        <span>Note</span>
        <input
          value={filters.note}
          placeholder="Shown in the title"
          onChange={(event) =>
            onChange({ ...filters, note: event.target.value })
          }
        />
      </label>
      {changed ? (
        <Button
          variant="ghost"
          size="small"
          onClick={() => onChange(defaultFilters)}
        >
          Reset
        </Button>
      ) : null}
    </div>
  );
}

export function Board({
  shows = () => true,
}: {
  shows?: (label: string) => boolean;
}) {
  const [filters, setFilters] = useState(defaultFilters);
  const rows = filtered(filters);
  const total = sum(rows);
  const days = totals(rows, (row) => row.day);
  const names = channels.filter((name) => filters.channels.includes(name));
  const perDay = names.map((name) => {
    const own = new Map(
      totals(
        rows.filter((row) => row.channel === name),
        (row) => row.day,
      ),
    );
    return { name, values: days.map(([day]) => own.get(day) ?? 0) };
  });
  const byCountry = totals(rows, (row) => row.country).map(([label]) => ({
    label,
    values: names.map((name) =>
      sum(rows.filter((row) => row.country === label && row.channel === name)),
    ),
  }));
  const online = sum(rows.filter((row) => row.channel === "web"));
  const detail = totals(rows, (row) => row.country).sort(
    ([, a], [, b]) => b - a,
  );
  const widgets: Record<string, ReactNode> = {
    Total: (
      <Widget title="Total">
        {rows.length ? (
          <Value value={total} compare={total * 0.917} />
        ) : (
          <Nothing />
        )}
      </Widget>
    ),
    "Daily sales": (
      <Widget title="Daily sales">
        <Trend values={days.map(([, value]) => value)} />
      </Widget>
    ),
    "Sold online": (
      <Widget title="Sold online">
        {total ? (
          <Gauge
            value={online / total}
            ranges={[
              { from: 0, to: 0.3, label: "low" },
              { from: 0.3, to: 0.55, label: "ok" },
              { from: 0.55, to: 1, label: "great" },
            ]}
          />
        ) : (
          <Nothing />
        )}
      </Widget>
    ),
    "Share by channel": (
      <Widget title="Share by channel">
        <Donut
          slices={names.map((name): [string, number] => [
            name,
            sum(rows.filter((row) => row.channel === name)),
          ])}
        />
      </Widget>
    ),
    "Per day": (
      <Widget title="Per day" size="full">
        <Legend names={names} />
        <Lines
          x={days.map(([day]) => day)}
          series={perDay}
          mark={{ value: 3000, label: "Target" }}
        />
      </Widget>
    ),
    "By country": (
      <Widget title="By country" size="half">
        <Legend names={names} />
        <Bars names={names} groups={byCountry} />
      </Widget>
    ),
    "Order size": (
      <Widget title="Order size" size="half">
        <BoxPlot
          boxes={totals(rows, (row) => row.country).map(([label]) => ({
            label,
            ...quartiles(
              rows
                .filter((row) => row.country === label)
                .map((row) => row.amount),
            ),
          }))}
        />
      </Widget>
    ),
    "Orders by day": (
      <Widget title="Orders by day" size="full">
        <Lines
          dots
          x={days.map(([day]) => day)}
          series={[
            {
              name: "Orders",
              values: days.map(
                ([day]) => rows.filter((row) => row.day === day).length,
              ),
            },
          ]}
        />
      </Widget>
    ),
    Detail: (
      <Widget title="Detail" subtitle="Countries by revenue" size="full">
        {detail.length ? (
          <table className="sx-detail">
            <thead>
              <tr>
                <th>country</th>
                <th>revenue</th>
                <th>share</th>
                <th>report</th>
              </tr>
            </thead>
            <tbody>
              {detail.map(([country, value]) => (
                <tr key={country}>
                  <td>{country}</td>
                  <td>{Math.round(value).toLocaleString("en")}</td>
                  <td>
                    <span className="sx-share">
                      <i style={{ width: `${(value / total) * 100}%` }} />
                    </span>
                    {((value / total) * 100).toFixed(1)}%
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ax-link"
                      onClick={() =>
                        copy(
                          `https://reports.example.com/${country}`,
                          "Report link",
                        )
                      }
                    >
                      Open <Glyph name="external" size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Nothing />
        )}
      </Widget>
    ),
  };
  return (
    <div className="sx-board">
      <FilterBar filters={filters} onChange={setFilters} />
      <div className="sx-section">
        <h2>Revenue{filters.note ? ` - ${filters.note}` : ""}</h2>
        {shows("orders.csv") ? (
          <Button
            variant="secondary"
            size="small"
            onClick={() => download("orders.csv")}
          >
            <Glyph name="download" size={13} />
            orders.csv
          </Button>
        ) : null}
      </div>
      <div className="sx-grid">
        {Object.entries(widgets)
          .filter(([label]) => shows(label))
          .map(([label, node]) => (
            <div key={label} className="sx-cell">
              {node}
            </div>
          ))}
      </div>
    </div>
  );
}

/** The sample dashboard's SQL, in Shaper's own syntax. */
export const boardSql = `SELECT 'Revenue'::SECTION;

SELECT 'Country'::LABEL;
SELECT country::DROPDOWN AS country FROM orders GROUP BY 1 ORDER BY 1;

SELECT 'Channels'::LABEL;
SELECT channel::DROPDOWN_MULTI AS channels FROM orders GROUP BY 1;

SELECT 'Period'::LABEL;
SELECT min(day)::DATEPICKER_FROM AS from_day,
       max(day)::DATEPICKER_TO AS to_day FROM orders;

SELECT 'Note'::LABEL;
SELECT ''::INPUT AS note;

SELECT 'orders.csv'::DOWNLOAD_CSV AS "CSV";
SELECT * FROM orders;

SELECT 'Total'::LABEL;
SELECT sum(amount) AS total, (sum(amount) * 0.917)::COMPARE FROM orders;

SELECT 'Daily sales'::LABEL;
SELECT sum(amount)::TREND, day FROM orders GROUP BY day ORDER BY day;

SELECT 'Sold online'::LABEL;
SELECT (sum(amount) FILTER (channel = 'web') / sum(amount))::GAUGE_PERCENT,
       [0, 0.3, 0.55, 1]::RANGE, ['low', 'ok', 'great']::LABELS
FROM orders;

SELECT 'Share by channel'::LABEL;
SELECT channel::CATEGORY, sum(amount)::DONUTCHART_PERCENT
FROM orders GROUP BY ALL;

SELECT 'Per day'::LABEL;
SELECT 3000::YLINE, 'Target'::LABEL;
SELECT day::XAXIS, channel::CATEGORY, sum(amount)::LINECHART
FROM orders GROUP BY ALL ORDER BY ALL;

SELECT 'By country'::LABEL;
SELECT country::YAXIS, channel::CATEGORY, sum(amount)::BARCHART_STACKED
FROM orders GROUP BY ALL ORDER BY ALL;

SELECT 'Order size'::LABEL;
SELECT country::XAXIS, BOXPLOT(amount) FROM orders GROUP BY ALL;

SELECT 'Orders by day'::LABEL;
SELECT day::XAXIS, count()::SCATTERPLOT FROM orders GROUP BY ALL;

SELECT 'Detail'::LABEL;
SELECT 'Countries by revenue'::SUBTITLE;
SELECT country, sum(amount) AS revenue,
       (sum(amount) / sum(sum(amount)) OVER ())::PERCENT AS share,
       'https://reports.example.com/' || country AS report
FROM orders GROUP BY country ORDER BY revenue DESC;
`;
