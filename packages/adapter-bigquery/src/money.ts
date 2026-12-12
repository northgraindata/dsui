/* List prices in US dollars; a contract or a region may charge otherwise. */
const TIB = 1024 ** 4;
const GIB = 1024 ** 3;

export const queryCost = (billedBytes: number) => (billedBytes / TIB) * 6.25;

export const storageCost = (logicalBytes: number) =>
  (logicalBytes / GIB) * 0.02;

export const dollars = (value: number) =>
  `$${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
