import { z } from "zod";
import { InvalidDefinitionError } from "../shared/errors";

/**
 * Upper bounds the host enforces on both sides of the adapter process
 * boundary, like the dataset limits.
 */
export const COST_MAX_DAYS = 400;
export const COST_MAX_RECORDS = 50_000;
export const COST_MAX_WORKLOADS = 500;
export const COST_MAX_FINDINGS = 500;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Days are YYYY-MM-DD");
const kebab = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, "Must be kebab-case")
  .max(64);
const money = z.number().finite().min(0);
const tags = z.record(z.string().max(128), z.string().max(512));

const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Both days are included, and both are UTC days. */
export const costRangeSchema = z
  .object({ from: day, to: day })
  .refine(({ from, to }) => {
    const span = daysBetween(from, to);
    return span >= 0 && span < COST_MAX_DAYS;
  }, `A range runs forwards and covers at most ${COST_MAX_DAYS} days`);
export type CostRange = z.infer<typeof costRangeSchema>;

/** Something the system meters, such as a credit or a TiB scanned. */
export const costUnitSchema = z.object({
  id: kebab,
  /** Plural, as it reads after a quantity: `credits`, `TiB scanned`. */
  label: z.string().min(1).max(64),
  /** Public list price in USD. Omit it when the vendor publishes none. */
  listPrice: money.optional(),
});
export type CostUnit = z.infer<typeof costUnitSchema>;

/**
 * What one resource used on one day.
 *
 * Either `amount`, when the vendor itself says what it billed, or `unit` and
 * `quantity`, which a consumer prices. A record with both keeps the billed
 * amount as the money and the quantity as information.
 */
export const costRecordSchema = z
  .object({
    day,
    /** The thing that is billed: a warehouse, a bucket, a code location. */
    resource: z.string().min(1).max(512),
    /**
     * Open string. Well-known values are `compute`, `storage`, `transfer` and
     * `orchestration`.
     */
    category: kebab,
    unit: kebab.optional(),
    quantity: z.number().finite().min(0).optional(),
    /** Billed USD, only when the source reports it. */
    amount: money.optional(),
    tags: tags.optional(),
  })
  .refine(
    (record) =>
      record.amount !== undefined ||
      (record.unit !== undefined && record.quantity !== undefined),
    "A record needs a billed amount, or a unit and a quantity",
  );
export type CostRecord = z.infer<typeof costRecordSchema>;

export const costUsageSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    units: z.array(costUnitSchema).max(64),
    records: z.array(costRecordSchema).max(COST_MAX_RECORDS),
  }),
  /** This connection has no bill at all, such as a self-hosted install. */
  z.object({
    status: z.literal("not-billed"),
    reason: z.string().min(1).max(1_000),
  }),
  /**
   * The connection works but lacks something billing needs, such as an
   * optional API key. Not an error: the consumer asks the person to add it.
   */
  z.object({
    status: z.literal("not-configured"),
    /** Labels of the missing connection fields or grants. */
    missing: z.array(z.string().min(1).max(128)).min(1).max(16),
    hint: z.string().min(1).max(1_000),
  }),
]);
export type CostUsage = z.infer<typeof costUsageSchema>;

/** Work that explains part of one resource's cost over the asked range. */
export const costWorkloadSchema = z.object({
  id: z.string().min(1).max(512),
  name: z.string().min(1).max(2_000),
  /** Matches `CostRecord.resource`. */
  resource: z.string().min(1).max(512),
  /** The part of that resource's cost in the range, from 0 to 1. */
  share: z.number().min(0).max(1),
  owner: z.string().max(256).optional(),
  runs: z.number().int().min(0).optional(),
  tags: tags.optional(),
});
export type CostWorkload = z.infer<typeof costWorkloadSchema>;

export const costWorkloadInputSchema = z.object({
  range: costRangeSchema,
  limit: z.number().int().min(1).max(COST_MAX_WORKLOADS).default(50),
});

/** A way to spend less, with what it rests on. */
export const costFindingSchema = z.object({
  /** Stable across runs, so a dismissed finding stays dismissed. */
  id: z.string().min(1).max(512),
  title: z.string().min(1).max(256),
  resource: z.string().min(1).max(512),
  detail: z.string().max(2_000).optional(),
  evidence: z
    .array(
      z.object({
        label: z.string().min(1).max(128),
        value: z.string().max(256),
      }),
    )
    .max(12),
  /**
   * Saved in a month. In units where possible, so the consumer prices it the
   * same way as the usage; in USD only for billed sources.
   */
  saving: z.union([
    z.object({ unit: kebab, quantity: z.number().finite().min(0) }),
    z.object({ amount: money }),
  ]),
  effort: z.enum(["action", "config", "code"]),
  /** An action of this adapter that applies the finding. */
  action: z
    .object({
      id: z.string().min(1).max(128),
      label: z.string().min(1).max(128),
      input: z.unknown().optional(),
    })
    .optional(),
});
export type CostFinding = z.infer<typeof costFindingSchema>;

export const costWorkloadsSchema = z
  .array(costWorkloadSchema)
  .max(COST_MAX_WORKLOADS);
export const costFindingsSchema = z
  .array(costFindingSchema)
  .max(COST_MAX_FINDINGS);

/**
 * What an adapter offers when it knows what its system costs.
 *
 * Every read answers from billing, metering, history or catalog views, never
 * by scanning data, and never changes anything. A read must not wake a
 * suspended service; where a system cannot answer without starting compute,
 * the adapter says so and the consumer asks rarely.
 */
export interface CostsCapability<TContext = unknown> {
  usage(range: CostRange, ctx: TContext): Promise<CostUsage> | CostUsage;
  /** The most expensive work in the range. */
  workloads?(
    input: { range: CostRange; limit: number },
    ctx: TContext,
  ): Promise<readonly CostWorkload[]> | readonly CostWorkload[];
  findings?(
    ctx: TContext,
  ): Promise<readonly CostFinding[]> | readonly CostFinding[];
}

/** Declares the cost capability; a typed identity function like `defineDatasets`. */
export function defineCosts<TContext = unknown>(
  capability: CostsCapability<TContext>,
): CostsCapability<TContext> {
  if (
    !capability ||
    typeof capability.usage !== "function" ||
    ![capability.workloads, capability.findings].every(
      (member) => member === undefined || typeof member === "function",
    )
  )
    throw new InvalidDefinitionError(
      "Costs capability requires a usage function; workloads and findings are optional functions",
    );
  return capability;
}
