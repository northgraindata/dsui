// OPENROUTER_API_KEY=... bun lab/eval.ts [--n 3] [caseId ...]
import { mkdirSync, writeFileSync } from "node:fs";
import { cases } from "./cases";
import { runChat } from "./chat";

const args = process.argv.slice(2);
const n = Number(args[args.indexOf("--n") + 1]) || 1;
const only = args.filter(
  (arg, index) => !arg.startsWith("--") && args[index - 1] !== "--n",
);
const picked = cases.filter((item) => !only.length || only.includes(item.id));
const dir = `lab/out/${new Date().toISOString().replace(/[:.]/g, "-")}`;
mkdirSync(dir, { recursive: true });

let total = 0;
const rows: string[] = [];
for (const item of picked) {
  let passed = 0;
  for (let attempt = 1; attempt <= n; attempt++) {
    const run = await runChat(item);
    const problems = item.check(run);
    total += run.costUsd;
    if (!problems.length) passed++;
    const calls =
      run.tools
        .map((tool) => `${tool.name}${tool.truncated ? "(CUT)" : ""}`)
        .join(", ") || "no tools";
    writeFileSync(
      `${dir}/${item.id}-${attempt}.md`,
      `# ${item.id} #${attempt}\n\nsaid: ${item.say}\n\nproblems: ${problems.join("; ") || "none"}\n\ntools: ${calls}\n\ncost: $${run.costUsd.toFixed(4)}  time: ${run.ms}ms\n\n## answer\n\n${run.answer}\n`,
    );
    writeFileSync(
      `${dir}/${item.id}-${attempt}.json`,
      JSON.stringify(
        {
          item: { id: item.id, say: item.say },
          run: { ...run, workspace: undefined, calls: run.workspace.seen },
          problems,
        },
        null,
        1,
      ),
    );
    if (problems.length)
      console.log(`  ${item.id} #${attempt}: ${problems.join("; ")}`);
  }
  rows.push(`${item.id.padEnd(24)} ${passed}/${n}`);
}
console.log(
  `\n${rows.join("\n")}\n\ncost $${total.toFixed(4)}  traces in ${dir}`,
);
