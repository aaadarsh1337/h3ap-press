import { Marked } from "marked";
import hljs from "highlight.js";
import { parseWriteupWithDeps, parseFrontmatter, slugify, escapeHtml } from "../public/lib/parser-core.js";

export { parseFrontmatter, slugify, escapeHtml };

export function parseWriteup(rawMarkdown, options = {}) {
  return parseWriteupWithDeps(rawMarkdown, { Marked, hljs }, options);
}
