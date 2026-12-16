const CALLOUT_TYPES = new Set(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Parse a lightweight YAML frontmatter block (`--- ... ---`) at the top of Markdown.
 */
export function parseFrontmatter(rawMarkdown) {
  const normalized = String(rawMarkdown || "").replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized };
  }

  const yamlBlock = match[1];
  const body = match[2];
  const meta = {};
  let currentArrayKey = null;

  for (const rawLine of yamlBlock.split("\n")) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith("#")) continue;

    const listItemMatch = line.match(/^\s+-\s+(.+)$/);
    if (listItemMatch && currentArrayKey) {
      meta[currentArrayKey].push(unquote(listItemMatch[1]));
      continue;
    }

    currentArrayKey = null;
    const kvMatch = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kvMatch) continue;

    const key = kvMatch[1].trim();
    const rawVal = kvMatch[2].trim();

    if (!rawVal) {
      meta[key] = [];
      currentArrayKey = key;
    } else if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
      const inner = rawVal.slice(1, -1).trim();
      meta[key] = inner
        ? inner.split(",").map((item) => unquote(item)).filter(Boolean)
        : [];
    } else if (rawVal === "true") {
      meta[key] = true;
    } else if (rawVal === "false") {
      meta[key] = false;
    } else {
      meta[key] = unquote(rawVal);
    }
  }

  return { meta, body };
}

export function slugify(text) {
  return (
    String(text || "")
      .toLowerCase()
      .replace(/<[^>]*>/g, "")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section"
  );
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripHtml(html) {
  return String(html).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function extractLeadingH1(body) {
  const lines = body.split("\n");
  let idx = 0;
  while (idx < lines.length && lines[idx].trim() === "") idx++;
  if (idx < lines.length) {
    const h1Match = lines[idx].match(/^#\s+(.+?)\s*#*\s*$/);
    if (h1Match) {
      lines.splice(idx, 1);
      return {
        extractedTitle: h1Match[1].trim(),
        cleanedBody: lines.join("\n").replace(/^\n+/, "")
      };
    }
  }
  return { extractedTitle: null, cleanedBody: body };
}

/**
 * Parse Markdown into structured metadata, highlighted HTML, chapter headings,
 * reading stats, and referenced image URLs. Works in both Node and Browser.
 */
export function parseWriteupWithDeps(rawMarkdown, { Marked, hljs = null }, options = {}) {
  const { meta, body } = parseFrontmatter(rawMarkdown);
  const { extractedTitle, cleanedBody } = extractLeadingH1(body);

  const fallbackName = options.filename
    ? options.filename.replace(/\.(md|markdown)$/i, "").replace(/[-_]+/g, " ")
    : "UNTITLED WRITEUP";

  const title = (meta.title && String(meta.title).trim()) || extractedTitle || fallbackName;
  const slug = slugify(meta.slug || options.filename?.replace(/\.(md|markdown)$/i, "") || title);

  const headings = [];
  const slugCounts = new Map();
  let h2Index = 0;
  let figureIndex = 0;
  const imageRefs = [];

  const marked = new Marked({ gfm: true, breaks: false });

  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const innerHtml = this.parser.parseInline(tokens);
        const plainText = stripHtml(innerHtml);
        const baseSlug = slugify(plainText);
        const count = slugCounts.get(baseSlug) || 0;
        slugCounts.set(baseSlug, count + 1);
        const id = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`;

        if (depth === 2) {
          h2Index += 1;
          const num = String(h2Index).padStart(2, "0");
          headings.push({ id, text: plainText, depth, num });
          return `
<h2 id="${escapeHtml(id)}" class="chapter-heading">
  <span class="sec-num">${num}</span>
  <span class="sec-title">${innerHtml}</span>
  <a class="sec-anchor" href="#${escapeHtml(id)}" aria-label="Link to ${escapeHtml(plainText)}">#</a>
</h2>\n`;
        }

        if (depth === 3) {
          headings.push({ id, text: plainText, depth, num: null });
          return `<h3 id="${escapeHtml(id)}" class="sub-heading">${innerHtml} <a class="sec-anchor" href="#${escapeHtml(id)}" aria-hidden="true">#</a></h3>\n`;
        }

        return `<h${depth} id="${escapeHtml(id)}">${innerHtml}</h${depth}>\n`;
      },

      code({ text, lang }) {
        const cleanLang = (lang || "").trim().split(/\s+/)[0].toLowerCase();
        const displayLang = cleanLang ? cleanLang.toUpperCase() : "TEXT";
        let highlighted = escapeHtml(text);

        if (hljs) {
          if (cleanLang && hljs.getLanguage && hljs.getLanguage(cleanLang)) {
            highlighted = hljs.highlight(text, { language: cleanLang, ignoreIllegals: true }).value;
          } else if (cleanLang && hljs.highlightAuto) {
            highlighted = hljs.highlightAuto(text).value;
          }
        }

        return `
<div class="code-frame">
  <div class="code-bar">
    <span class="code-lang">${escapeHtml(displayLang.toLowerCase())}</span>
    <button class="code-copy" type="button" data-copy-code>Copy</button>
  </div>
  <pre><code class="hljs${cleanLang ? ` language-${escapeHtml(cleanLang)}` : ""}">${highlighted}</code></pre>
</div>\n`;
      },

      blockquote({ tokens }) {
        const inner = this.parser.parse(tokens);
        const calloutMatch = inner.match(
          /^<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*)$/i
        );
        if (calloutMatch) {
          const kind = calloutMatch[1].toUpperCase();
          if (CALLOUT_TYPES.has(kind)) {
            const rest = `<p>${calloutMatch[2]}`;
            return `
<aside class="callout callout-${kind.toLowerCase()}" role="note">
  <div class="callout-label">${kind}</div>
  <div class="callout-body">${rest}</div>
</aside>\n`;
          }
        }
        return `<blockquote class="editorial-quote">${inner}</blockquote>\n`;
      },

      image({ href, title: imgTitle, text }) {
        figureIndex += 1;
        const figNum = String(figureIndex).padStart(2, "0");
        const cleanHref = href || "";
        imageRefs.push(cleanHref);
        const altText = text || imgTitle || `Figure ${figNum}`;
        const caption = text || imgTitle || "";

        return `
<figure class="md-figure">
  <img src="${escapeHtml(cleanHref)}" alt="${escapeHtml(altText)}" class="md-inline-img" data-zoomable />
  <figcaption class="md-figcaption">
    <span class="fig-tag">Fig. ${figNum}</span>
    ${caption ? `<span class="fig-cap">${escapeHtml(caption)}</span>` : ""}
  </figcaption>
</figure>\n`;
      },

      html({ raw, text }) {
        return escapeHtml(raw ?? text ?? "");
      },

      link({ href, title: linkTitle, tokens }) {
        const rawHref = String(href || "").trim();
        const isSafe =
          /^https?:\/\//i.test(rawHref) ||
          /^mailto:/i.test(rawHref) ||
          rawHref.startsWith("#") ||
          rawHref.startsWith("/") ||
          rawHref.startsWith("./") ||
          rawHref.startsWith("../");
        const safeHref = isSafe ? rawHref : "#";
        const label = this.parser.parseInline(tokens);
        const titleAttr = linkTitle ? ` title="${escapeHtml(linkTitle)}"` : "";
        const externalAttrs = /^https?:\/\//i.test(safeHref)
          ? ' target="_blank" rel="noopener noreferrer"'
          : "";
        return `<a href="${escapeHtml(safeHref)}"${titleAttr}${externalAttrs}>${label}</a>`;
      },

      table(token) {
        const headerCells = token.header
          .map((cell, i) => {
            const align = token.align[i] ? ` style="text-align:${token.align[i]}"` : "";
            return `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`;
          })
          .join("");

        const bodyRows = token.rows
          .map((row) => {
            const tds = row
              .map((cell, i) => {
                const align = token.align[i] ? ` style="text-align:${token.align[i]}"` : "";
                return `<td${align}>${this.parser.parseInline(cell.tokens)}</td>`;
              })
              .join("");
            return `<tr>${tds}</tr>`;
          })
          .join("\n");

        return `
<div class="table-wrap">
  <table class="spec-table">
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</div>\n`;
      }
    }
  });

  const html = marked.parse(cleanedBody);
  const plain = stripHtml(html);
  const wordCount = plain ? plain.split(/\s+/).length : 0;
  const readingTime = Math.max(1, Math.ceil(wordCount / 220));

  const tags = Array.isArray(meta.tags)
    ? meta.tags
    : typeof meta.tags === "string"
      ? meta.tags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

  return {
    id: slug,
    slug,
    filename: options.filename || `${slug}.md`,
    meta: {
      title,
      subtitle: meta.subtitle || meta.description || meta.summary || "",
      author: meta.author || "",
      author_handle: meta.author_handle || meta.handle || "",
      author_role: meta.author_role || meta.desk || "",
      seal: meta.seal || meta.kanji || "",
      accent: meta.accent || "",
      date: meta.date || new Date().toISOString().slice(0, 10),
      serial: meta.serial || "",
      art: meta.art || options.defaultArt || "hero",
      tags,
      category: meta.category || tags[0] || "WRITEUP"
    },
    html,
    headings,
    wordCount,
    readingTime,
    imageRefs
  };
}
