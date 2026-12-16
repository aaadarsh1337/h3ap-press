#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { parseWriteup } from "../src/node-parser.js";
import { getPlateInfo, loadTeamRoster, resolveInlineImages } from "../src/assets.js";
import { renderWriteupBundle } from "../public/lib/renderer.js";
import { publishUnlistedGist } from "../public/lib/gist.js";

async function loadDotEnv(cwd = process.cwd()) {
  try {
    const raw = await fs.readFile(path.join(cwd, ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // .env is optional
  }
}

function printUsage() {
  console.log(`H3ap Press CLI: Render .md writeups and publish unlisted GistXY folios

Usage:
  writeup preview <file1.md> [file2.md ...] [options]
  writeup publish <file1.md> [file2.md ...] [options]

Options:
  --art <name>       Background hero plate: hero | blade | courtyard | rooftop | monolith | none
  --author <name>    Fallback author name (if omitted in frontmatter)
  --handle <handle>  Fallback author handle (e.g. @alice)
  --role <desk>      Fallback author desk/role (e.g. SECURITY DESK)
  --seal <glyph>     Fallback 1-2 char hanko seal (e.g. 影 or AL)
  --roster <path>    Path to custom authors.json roster
  --title <title>    Folio title (when compiling multiple .md files)
  --desc <text>      GitHub Gist description (publish)
  --update <gistId>  Update an existing Gist ID instead of creating a new one
  --out <dir>        Output directory for rendered files (default: ./dist)
  --single-file      Emit a single self-contained index.html
  -h, --help         Show this help
`);
}

async function compileFiles(mdPaths, values) {
  const roster = await loadTeamRoster(values.roster ? path.resolve(values.roster) : null);
  const parsedDocs = [];
  const plateKeysNeeded = new Set();

  for (const inputPath of mdPaths) {
    const absPath = path.resolve(inputPath);
    const raw = await fs.readFile(absPath, "utf8");
    const doc = parseWriteup(raw, {
      filename: path.basename(absPath),
      defaultArt: values.art || "hero"
    });

    const { html, warnings } = await resolveInlineImages(doc.html, {
      baseDir: path.dirname(absPath)
    });
    for (const w of warnings) {
      console.warn(`[warn] ${path.basename(absPath)}: ${w}`);
    }
    doc.html = html;

    if (values.art && doc.meta.art === (values.art || "hero")) {
      doc.meta.art = values.art;
    }
    if (doc.meta.art && doc.meta.art !== "none") {
      plateKeysNeeded.add(doc.meta.art);
    }

    parsedDocs.push(doc);
  }

  const platesByKey = {};
  for (const key of plateKeysNeeded) {
    const info = await getPlateInfo(key);
    if (info) platesByKey[info.key] = info;
  }

  const fallbackAuthor =
    values.author || values.handle || values.role || values.seal
      ? {
          name: values.author || undefined,
          handle: values.handle || undefined,
          role: values.role || undefined,
          seal: values.seal || undefined
        }
      : null;

  return renderWriteupBundle({
    writeups: parsedDocs,
    platesByKey,
    roster,
    fallbackAuthor,
    folioTitle: values.title || "H3ap Folio",
    inlineAll: !values.split
  });
}

async function writeDist(outDir, files) {
  const absOut = path.resolve(outDir);
  await fs.mkdir(absOut, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(absOut, name), content, "utf8");
  }
  return absOut;
}

async function main() {
  await loadDotEnv();

  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      art: { type: "string" },
      author: { type: "string" },
      handle: { type: "string" },
      role: { type: "string" },
      seal: { type: "string" },
      roster: { type: "string" },
      title: { type: "string" },
      desc: { type: "string" },
      update: { type: "string" },
      out: { type: "string" },
      "single-file": { type: "boolean", default: false },
      split: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false }
    }
  });

  const command = positionals[0];
  const mdPaths = positionals.slice(1);

  if (values.help || !command || mdPaths.length === 0) {
    printUsage();
    process.exit(values.help ? 0 : 1);
  }

  if (command !== "preview" && command !== "publish") {
    console.error(`Unknown command: ${command}`);
    printUsage();
    process.exit(1);
  }

  const bundle = await compileFiles(mdPaths, values);

  if (command === "preview" || values.out) {
    const outDir = await writeDist(values.out || "./dist", bundle.files);
    console.log(`Rendered ${bundle.enriched.length} reel(s) -> ${path.join(outDir, "index.html")}`);
  }

  if (command === "publish") {
    const token = process.env.GITHUB_TOKEN;
    if (!token) {
      console.error("Error: GITHUB_TOKEN environment variable (or .env entry) is required to publish.");
      process.exit(1);
    }

    const first = bundle.enriched[0];
    const defaultDesc =
      bundle.enriched.length > 1
        ? `${values.title || "H3ap Folio"} (${bundle.enriched.length} writeups)`
        : `${first.title} · ${first.author.name}`;

    const result = await publishUnlistedGist({
      token,
      files: bundle.files,
      description: values.desc || defaultDesc,
      gistId: values.update || null
    });

    console.log("\nPublished unlisted Gist:");
    console.log(`  Gist : ${result.gistUrl}`);
    console.log(`  Live : ${result.gistxyUrl}`);
    console.log(`  Files: ${result.files.join(", ")}`);
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
