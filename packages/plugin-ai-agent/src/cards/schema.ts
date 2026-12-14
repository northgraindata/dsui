import { z } from "@northgraindata/dsui-plugin-sdk";

const text = (max: number) => z.string().trim().min(1).max(max);
const value = z.number().finite();

const unit = z
  .enum(["number", "money", "percent"])
  .default("number")
  .describe("How values are written. Money uses currency.");
const currency = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .default("USD")
  .describe("ISO 4217 code, used when unit is money.");

/** What every card says about itself, whatever it shows. */
const common = {
  title: text(90).describe(
    "The finding, not the chart's name, such as 'Revenue last week: $412,380, up 6.2%'.",
  ),
  subtitle: text(140)
    .optional()
    .describe("One sentence of context, such as what explains the change."),
  topic: text(40).describe(
    "A few words for the header, such as 'revenue by country'.",
  ),
  source: text(80).describe(
    "Where the numbers come from, as parts split by '·', such as 'fct_revenue · Snowflake'. A part naming a tool shows as its logo.",
  ),
  serviceId: z
    .string()
    .min(1)
    .optional()
    .describe("The service the numbers come from; shows its icon."),
};

const chartCard = z.object({
  type: z.literal("chart"),
  ...common,
  chart: z
    .enum(["bars", "columns", "line"])
    .describe(
      "bars: categories ranked side by side, such as countries (at most 12). columns: a few periods, such as days of a week (at most 14). line: a trend over many points.",
    ),
  unit,
  currency,
  labels: z.array(text(40)).min(1).max(400),
  series: z
    .array(z.object({ name: text(40), values: z.array(value).min(1).max(400) }))
    .min(1)
    .max(2)
    .describe(
      "Values in label order. A second series is the period compared against: it is drawn muted and the change to it is shown.",
    ),
  highlight: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("The index of the label the title is about."),
});

const kpiCard = z.object({
  type: z.literal("kpi"),
  ...common,
  metrics: z
    .array(
      z.object({
        label: text(40),
        value,
        previous: value
          .optional()
          .describe("The value it is compared against."),
        compared: text(60)
          .optional()
          .describe("What previous is, such as 'the week before'."),
        unit,
        currency,
        higherIsBetter: z
          .boolean()
          .default(true)
          .describe(
            "False for costs, errors and refunds, so a rise shows red.",
          ),
        trend: z
          .array(value)
          .min(2)
          .max(90)
          .optional()
          .describe("Recent values, oldest first, ending with value."),
        trendLabel: text(40).optional().describe("Such as 'last 12 weeks'."),
      }),
    )
    .min(1)
    .max(4)
    .describe(
      "One number, shown large with its trend, or up to four side by side.",
    ),
});

const lineageCard = z.object({
  type: z.literal("lineage"),
  ...common,
  nodes: z
    .array(
      z.object({
        id: text(80),
        label: text(48),
        note: text(48)
          .optional()
          .describe("Its state in a few words, such as 'stale since 03:10'."),
        state: z
          .enum(["broken", "changed", "affected"])
          .optional()
          .describe(
            "broken: where it fails. changed: what was or will be changed. affected: what that reaches. Leave out for the rest.",
          ),
        serviceId: z.string().min(1).optional(),
        tool: text(24)
          .optional()
          .describe(
            "What runs or holds it, such as dbt, Airflow or Snowflake; shows its logo.",
          ),
      }),
    )
    .min(2)
    .max(14),
  edges: z
    // Not a tuple: its JSON Schema is one Claude rejects, failing every turn.
    .array(z.array(text(80)).length(2))
    .min(1)
    .max(30)
    .describe("[from, to] node ids, in the direction data flows."),
});

const qualityCard = z.object({
  type: z.literal("quality"),
  ...common,
  labels: z.array(text(40)).min(2).max(120),
  values: z.array(value).min(2).max(120),
  expected: z
    .object({ low: z.array(value), high: z.array(value) })
    .describe("The range each value usually falls in, one bound per label."),
  checks: z
    .array(
      z.object({
        label: text(40),
        value: text(24),
        usual: text(32).optional(),
        failing: z.boolean().default(false),
      }),
    )
    .max(4)
    .default([]),
});

const LIMITS = { bars: 12, columns: 14, line: 400 } as const;

type Issue = (path: (string | number)[], message: string) => void;

function checkChart(card: z.infer<typeof chartCard>, issue: Issue) {
  for (const [index, item] of card.series.entries())
    if (item.values.length !== card.labels.length)
      issue(["series", index, "values"], "Give one value per label");
  if (card.labels.length > LIMITS[card.chart])
    issue(
      ["labels"],
      `A ${card.chart} chart shows at most ${LIMITS[card.chart]} labels`,
    );
  if (card.highlight !== undefined && card.highlight >= card.labels.length)
    issue(["highlight"], "Highlight a label that exists");
}

function checkLineage(card: z.infer<typeof lineageCard>, issue: Issue) {
  const ids = new Set(card.nodes.map((node) => node.id));
  if (ids.size !== card.nodes.length)
    issue(["nodes"], "Node ids must be unique");
  for (const [index, [from, to]] of card.edges.entries())
    if (!(ids.has(from) && ids.has(to)) || from === to)
      issue(["edges", index], "Join two different nodes that exist");
}

function checkQuality(card: z.infer<typeof qualityCard>, issue: Issue) {
  for (const [path, list] of [
    ["values", card.values],
    ["expected", card.expected.low],
    ["expected", card.expected.high],
  ] as const)
    if (list.length !== card.labels.length)
      issue([path], "Give one value per label");
}

/** Rules across fields, which a JSON schema cannot carry. */
function check(card: z.infer<typeof cardShape>, ctx: z.RefinementCtx) {
  const issue: Issue = (path, message) =>
    ctx.addIssue({ code: "custom", path, message });
  if (card.type === "chart") checkChart(card, issue);
  if (card.type === "lineage") checkLineage(card, issue);
  if (card.type === "quality") checkQuality(card, issue);
}

const cardShape = z.discriminatedUnion("type", [
  chartCard,
  kpiCard,
  lineageCard,
  qualityCard,
]);

export const cardSchema = cardShape.superRefine(check);

export type Card = z.infer<typeof cardShape>;
export type ChartCard = Extract<Card, { type: "chart" }>;
export type KpiCard = Extract<Card, { type: "kpi" }>;
export type LineageCard = Extract<Card, { type: "lineage" }>;
export type QualityCard = Extract<Card, { type: "quality" }>;
