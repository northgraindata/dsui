import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

const ROOT = process.cwd();
const PUBLIC_SKILLS_DIR = path.join(ROOT, "skills");
const INTERNAL_SKILLS_DIR = path.join(ROOT, ".agents", "skills");
const DOCS_CONTENT_DIR = path.join(ROOT, "apps", "docs", "content", "docs");

interface SkillFrontmatter {
  name?: unknown;
  description?: unknown;
  metadata?: {
    internal?: unknown;
  };
}

function listSkillDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((entry) =>
    statSync(path.join(dir, entry)).isDirectory(),
  );
}

function parseFrontmatter(filePath: string): {
  frontmatter: SkillFrontmatter;
  body: string;
} {
  const raw = readFileSync(filePath, "utf8");
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    throw new Error(`${filePath}: missing YAML frontmatter`);
  }
  const frontmatter = parse(match[1]) as SkillFrontmatter;
  return { frontmatter, body: match[2] };
}

function validateDocLinks(filePath: string, body: string, errors: string[]) {
  const pattern =
    /https:\/\/dsui\.northgraindata\.com\/docs\/([a-z0-9/_-]+)\.md/g;
  for (const match of body.matchAll(pattern)) {
    const slug = match[1];
    if (slug.includes("<") || slug.includes("*")) continue;
    const mdxPath = path.join(DOCS_CONTENT_DIR, `${slug}.mdx`);
    const mdPath = path.join(DOCS_CONTENT_DIR, `${slug}.md`);
    const indexMdxPath = path.join(DOCS_CONTENT_DIR, slug, "index.mdx");
    if (
      !existsSync(mdxPath) &&
      !existsSync(mdPath) &&
      !existsSync(indexMdxPath)
    ) {
      errors.push(`${filePath}: broken docs link target "${slug}.md"`);
    }
  }
}

function validatePublicSkill(
  dirName: string,
  seenNames: Set<string>,
  errors: string[],
) {
  const skillFile = path.join(PUBLIC_SKILLS_DIR, dirName, "SKILL.md");
  if (!existsSync(skillFile)) {
    errors.push(`${skillFile}: missing SKILL.md`);
    return;
  }
  const { frontmatter, body } = parseFrontmatter(skillFile);
  if (frontmatter.name !== dirName) {
    errors.push(
      `${skillFile}: frontmatter name "${String(frontmatter.name)}" must match directory "${dirName}"`,
    );
  }
  if (
    typeof frontmatter.description !== "string" ||
    frontmatter.description.trim().length < 20
  ) {
    errors.push(`${skillFile}: description must be a non-empty string`);
  }
  if (frontmatter.metadata?.internal === true) {
    errors.push(
      `${skillFile}: public skill must not set metadata.internal: true`,
    );
  }
  if (typeof frontmatter.name === "string") {
    seenNames.add(frontmatter.name);
  }
  validateDocLinks(skillFile, body, errors);
}

function validateInternalSkill(
  dirName: string,
  seenNames: Set<string>,
  errors: string[],
) {
  const skillFile = path.join(INTERNAL_SKILLS_DIR, dirName, "SKILL.md");
  if (!existsSync(skillFile)) {
    errors.push(`${skillFile}: missing SKILL.md`);
    return;
  }
  const { frontmatter } = parseFrontmatter(skillFile);
  if (frontmatter.metadata?.internal !== true) {
    errors.push(
      `${skillFile}: internal skill in .agents/skills/ must set metadata.internal: true`,
    );
  }
  if (typeof frontmatter.name !== "string") return;
  if (seenNames.has(frontmatter.name)) {
    errors.push(
      `${skillFile}: duplicate skill name "${frontmatter.name}" conflicts with public skills/`,
    );
  }
  seenNames.add(frontmatter.name);
}

function main() {
  const errors: string[] = [];
  const seenNames = new Set<string>();

  const publicDirs = listSkillDirs(PUBLIC_SKILLS_DIR);
  if (publicDirs.length === 0) {
    errors.push("skills/: expected at least one public skill directory");
  }
  for (const dirName of publicDirs) {
    validatePublicSkill(dirName, seenNames, errors);
  }

  const internalDirs = listSkillDirs(INTERNAL_SKILLS_DIR);
  for (const dirName of internalDirs) {
    validateInternalSkill(dirName, seenNames, errors);
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(`ERROR: ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Validated ${publicDirs.length} public skill(s) and ${internalDirs.length} internal skill(s).`,
  );
}

main();
