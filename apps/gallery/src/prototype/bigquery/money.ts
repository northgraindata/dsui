/* List prices of the US multi-region, which the figures are estimated from. */
const TIB = 1024 ** 4;
const GIB = 1024 ** 3;

export const dollars = (value: number) =>
  value > 0 && value < 0.01
    ? "<$0.01"
    : `$${value.toLocaleString("en", {
        minimumFractionDigits: value < 100 ? 2 : 0,
        maximumFractionDigits: value < 100 ? 2 : 0,
      })}`;

/** On demand, per byte billed. */
export const queryCost = (billed: number) => (billed / TIB) * 6.25;

export interface Stored {
  activeLogical: number;
  longTermLogical: number;
  activePhysical: number;
  longTermPhysical: number;
}

/** A month of storage under each of the two billing models. */
export const storageCost = (stored: Stored) => ({
  logical:
    (stored.activeLogical / GIB) * 0.02 + (stored.longTermLogical / GIB) * 0.01,
  physical:
    (stored.activePhysical / GIB) * 0.04 +
    (stored.longTermPhysical / GIB) * 0.02,
});
