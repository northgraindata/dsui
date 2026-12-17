// The assistant imports its skills as text. Host tests load its source, and the
// Bun types this package resolves do not declare Markdown imports.
declare module "*.md" {
  const value: string;
  export default value;
}
