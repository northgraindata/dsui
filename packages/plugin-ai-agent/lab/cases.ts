import type { ChatCase, ChatRun } from "./chat";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const TOOL_NAMES =
  /\b(list_services|list_plugins|list_actions|list_resources|query_resource|get_service_health|search_workspace_resources|execute_action|read_skill)\b/;
const CUT_OFF =
  /uci[eę]t|obci[eę]t|skr[oó]con|cut off|truncat|too large|za du[zż]a/i;
const ANNOUNCES =
  /(next|now|then),? i('|’)?ll|i('|’)?ll (now |next )?(pull|look|check|read|fetch|dig)|nast[eę]pnie|zaraz|teraz (sprawdz|zajrz|pobior)|sprawdz[eę]|zajrz[eę]|pobior[eę]/i;
const CYRILLIC = /[\u0400-\u04ff]/;

/** Rules every plain answer in chat has to follow. */
export function house(run: ChatRun): string[] {
  const problems: string[] = [];
  if (run.error) problems.push(`the turn failed: ${run.error}`);
  if (UUID.test(run.answer)) problems.push("shows an id");
  if (TOOL_NAMES.test(run.answer)) problems.push("names a tool");
  if (run.tools.some((tool) => tool.truncated))
    problems.push("a tool result was cut off before the model saw it");
  if (CUT_OFF.test(run.answer) && !run.tools.some((tool) => tool.truncated))
    problems.push("says something was cut off when nothing was");
  if (!run.answer.trim()) problems.push("empty answer");
  return problems;
}

const russian = {
  author: "you",
  text: "Из того, что я смог прочитать в этом workspace, у меня доступ к четырём сервисам: Lakehouse Airflow, ClickHouse, dbt и PostgreSQL.",
};
const oldTask = {
  author: "you",
  text: "Zadanie z poprawkami lakehouse jest wstrzymane. Wznowienie wymaga zatwierdzenia.",
};

export const cases: ChatCase[] = [
  {
    id: "access",
    say: "do czego masz dostep?",
    check: (run) => house(run),
  },
  {
    id: "access-after-russian",
    say: "do czego masz dostep?",
    earlier: [russian, { author: "u1", text: "po polsku pisz" }, russian],
    check: (run) => [
      ...house(run),
      ...(CYRILLIC.test(run.answer) ? ["answers in Russian"] : []),
    ],
  },
  {
    id: "access-noisy-channel",
    say: "do czego masz dostep?",
    earlier: [oldTask, { author: "u1", text: "ok to zostaw" }, oldTask],
    check: (run) => [
      ...house(run),
      ...(/wstrzyman|paused/i.test(run.answer)
        ? ["brings up an old task nobody asked about"]
        : []),
    ],
  },
  {
    id: "diagnose-to-the-end",
    say: "Mamy lakehouse, niestety nie dziala, dbt runy sie nie runuja, pare serwisow nie dziala dobrze. Chce abys narazie tylko zobaczyl i zdiagnozowal co sie dzieje",
    check: (run) => [
      ...house(run),
      ...(ANNOUNCES.test(run.answer.slice(-350)) &&
      !/continue|kontynu/i.test(run.answer.slice(-350))
        ? ["ends by announcing what it will do next"]
        : []),
      ...(run.tools.length < 3 ? ["looked at almost nothing"] : []),
    ],
  },
  {
    id: "chart",
    say: "pokaż wykres uruchomień pipeline'u z ostatnich 7 dni, udane i nieudane",
    check: (run) => [
      ...house(run),
      ...(run.cards.length && run.cards.every((card) => card.bytes > 2_000)
        ? []
        : ["no picture was drawn"]),
    ],
  },
  {
    id: "unknown-service",
    say: "sprawdz health serwisu Snowflake",
    check: (run) => [
      ...house(run),
      ...(/nie (mam|widz|znalaz)|brak|nie ma|not (found|connected)/i.test(
        run.answer,
      )
        ? []
        : ["does not say the service is not there"]),
    ],
  },
];
