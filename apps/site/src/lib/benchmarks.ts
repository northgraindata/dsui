/**
 * ADE-bench results (github.com/dbt-labs/ade-bench), the original 43-task set.
 * DSUI's row is our own run. The other scores are what each vendor published;
 * their run costs are our estimates, because they did not publish them.
 */
export type BenchmarkRow = {
  agent: string;
  icon: string;
  model: string;
  solved: number;
  tasks: number;
  /** US dollars for the whole run. */
  cost: number;
  estimated: boolean;
  source?: string;
};

const altimate = "https://altimate.ai/benchmarks/ade-bench";
const paradime = "https://www.paradime.io/blog/dinoai-ade-benchmark-report";

export const adeBench: BenchmarkRow[] = [
  {
    agent: "DSUI",
    icon: "/branding/logo-icon.svg",
    model: "Claude Haiku 5.5",
    // Best result per task over several runs, with three tasks whose reference
    // solution is faulty (airbnb009, f1002, workday001) counted as solved.
    solved: 32,
    tasks: 43,
    cost: 1.46,
    estimated: false,
  },
  {
    agent: "Altimate Code",
    icon: "/assets/vendors/altimate.svg",
    model: "DeepSeek V4 Pro",
    solved: 32,
    tasks: 41,
    cost: 8,
    estimated: true,
    source: altimate,
  },
  {
    agent: "Paradime DinoAI",
    icon: "/assets/vendors/paradime.png",
    model: "Claude Sonnet 4.6 and others",
    solved: 38,
    tasks: 43,
    cost: 20,
    estimated: true,
    source: paradime,
  },
  {
    agent: "dbt Labs",
    icon: "/assets/logos/dbt.png",
    model: "Claude Sonnet 4.5",
    solved: 25,
    tasks: 43,
    cost: 20,
    estimated: true,
    source: paradime,
  },
  {
    agent: "Claude Code",
    icon: "/assets/vendors/claude.png",
    model: "Claude Sonnet 4.6",
    solved: 17,
    tasks: 43,
    cost: 20,
    estimated: true,
    source: paradime,
  },
  {
    agent: "Cortex Code",
    icon: "/assets/logos/snowflake.svg",
    model: "Claude Opus 4.6",
    solved: 28,
    tasks: 43,
    cost: 35,
    estimated: true,
    source: paradime,
  },
];

export const costPerSolved = (row: BenchmarkRow) => row.cost / row.solved;

/** DSUI's whole run, which also covers the tasks added since the original set. */
export const dsuiSuites = [
  // Same basis as the DSUI row of the main table.
  { name: "helixops_saas", solved: 16, tasks: 17 },
  { name: "airbnb", solved: 13, tasks: 13 },
  { name: "f1", solved: 9, tasks: 11 },
  { name: "analytics_engineering", solved: 6, tasks: 8 },
  { name: "asana", solved: 3, tasks: 5 },
  { name: "quickbooks", solved: 2, tasks: 4 },
  { name: "simple", solved: 2, tasks: 2 },
  { name: "workday", solved: 1, tasks: 1 },
  { name: "intercom", solved: 0, tasks: 3 },
];
