import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import zlib from "node:zlib";

import { parseWriteup } from "../src/node-parser.js";
import { resolveAuthor } from "../public/lib/authors.js";
import { getPlateInfo, loadTeamRoster, resolveInlineImages } from "../src/assets.js";
import { renderWriteupBundle } from "../public/lib/renderer.js";
import { publishUnlistedGist, toGistxyUrl } from "../public/lib/gist.js";
import { createStudioServer, decodePublishPayload } from "../src/server.js";

const execFileAsync = promisify(execFile);

test("parseWriteup extracts frontmatter, leading H1, TOC headings, callouts, and inline images", () => {
  const md = `---
subtitle: "Clean summary"
author: "Hana Sato"
tags: [SYSTEMS, LAB]
art: "blade"
---

# Leading Title From H1

Intro paragraph.

## First Section

\`\`\`js
const x = 42;
\`\`\`

> [!WARNING]
> Check timing constraints.

![Architecture diagram](./arch.png)
`;

  const parsed = parseWriteup(md, { filename: "sample.md" });
  assert.equal(parsed.meta.title, "Leading Title From H1");
  assert.equal(parsed.meta.subtitle, "Clean summary");
  assert.deepEqual(parsed.meta.tags, ["SYSTEMS", "LAB"]);
  assert.equal(parsed.meta.art, "blade");
  assert.equal(parsed.headings.length, 1);
  assert.equal(parsed.headings[0].num, "01");
  assert.match(parsed.html, /callout-warning/);
  assert.match(parsed.html, /hljs language-js/);
  assert.match(parsed.html, /Fig\. 01/);
  assert.deepEqual(parsed.imageRefs, ["./arch.png"]);
  assert.doesNotMatch(parsed.html, /<h1\b/);
});

test("parseWriteup escapes raw HTML and blocks javascript: links", () => {
  const xssMd = `
<script>alert(1)</script>

[bad](javascript:alert(1)) and [ok](https://example.com)
`;
  const parsed = parseWriteup(xssMd);
  assert.doesNotMatch(parsed.html, /<script>/i);
  assert.doesNotMatch(parsed.html, /javascript:/i);
  assert.match(parsed.html, /rel="noopener noreferrer"/);
});

test("resolveAuthor differentiates roster authors and unknown writers deterministically", async () => {
  const defaultRoster = await loadTeamRoster();
  assert.ok(Array.isArray(defaultRoster));

  const roster = [
    { id: "alice", name: "Alice Chen", handle: "@alice", role: "RESEARCH", seal: "AC", accent: "#E11D2E" }
  ];
  const alice = resolveAuthor({ author: "Alice Chen" }, roster);
  assert.equal(alice.seal, "AC");
  assert.equal(alice.handle, "@alice");
  assert.equal(alice.role, "RESEARCH");

  const unknownA = resolveAuthor({ author: "Zoe Vance", author_role: "KERNEL" }, roster);
  const unknownB = resolveAuthor({ author: "Zoe Vance" }, roster);
  assert.equal(unknownA.seal, "ZV");
  assert.equal(unknownA.accent, unknownB.accent);
  assert.equal(unknownA.role, "KERNEL");
});

test("resolveInlineImages embeds local PNGs as data URIs and leaves HTTPS URLs intact", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "mp-img-"));
  const pngBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  );
  await fs.writeFile(path.join(tmpDir, "local.png"), pngBytes);

  const html = `<img src="./local.png" alt="a"><img src="https://example.com/ext.png" alt="b"><img src="./missing.png" alt="c">`;
  const res = await resolveInlineImages(html, { baseDir: tmpDir });

  assert.match(res.html, /src="data:image\/png;base64,/);
  assert.match(res.html, /src="https:\/\/example\.com\/ext\.png"/);
  assert.equal(res.warnings.length, 1);
  assert.match(res.warnings[0], /missing\.png/);

  await fs.rm(tmpDir, { recursive: true, force: true });
});

test("renderWriteupBundle produces readable single writeup and multi-author Reel Folio", async () => {
  const roster = [
    { id: "alice", name: "Alice Chen", handle: "@alice", role: "SYSTEMS", seal: "AC", accent: "#E11D2E" },
    { id: "bob", name: "Bob Park", handle: "@bob", role: "KERNEL", seal: "BP", accent: "#94A3B8" }
  ];
  const heroPlate = await getPlateInfo("hero");
  const bladePlate = await getPlateInfo("blade");
  const platesByKey = { hero: heroPlate, blade: bladePlate };

  const doc1 = parseWriteup("# Alpha Note\n\n## Intro\n\nBody one.", { filename: "alpha.md" });
  doc1.meta.author = "Alice Chen";
  doc1.meta.art = "hero";

  const single = renderWriteupBundle({
    writeups: [doc1],
    platesByKey,
    roster
  });

  assert.ok(single.files["index.html"]);
  assert.ok(single.files["styles.css"]);
  assert.ok(single.files["app.js"]);
  assert.equal(single.files["plates-data.js"], undefined);
  assert.doesNotMatch(single.files["index.html"], /<body[^>]*film-on/);
  assert.match(single.files["styles.css"], /\.article-column\s*\{\s*min-width:\s*0/);
  assert.match(single.files["styles.css"], /\.writeup-article img\s*\{[^}]*max-width:\s*100%/);

  const doc2 = parseWriteup("# Beta Note\n\n## Findings\n\nBody two.", { filename: "beta.md" });
  doc2.meta.author = "Bob Park";
  doc2.meta.art = "blade";

  const folio = renderWriteupBundle({
    writeups: [doc1, doc2],
    platesByKey,
    roster,
    folioTitle: "TEAM DISPATCH"
  });

  assert.ok(folio.files["plates-data.js"]);
  assert.match(folio.files["index.html"], /TEAM DISPATCH · 2 entries/);
  assert.match(folio.files["index.html"], />All</);
  assert.match(folio.files["index.html"], /Alice Chen/);
  assert.match(folio.files["index.html"], /Bob Park/);
});

test("publishUnlistedGist enforces public:false, supports updates, and formats GistHost URL", async () => {
  assert.equal(
    toGistxyUrl("https://gist.github.com/octocat/12345abc"),
    "https://gisthost.github.io/?12345abc"
  );

  let capturedRequest = null;
  const mockFetch = async (url, init) => {
    capturedRequest = { url, method: init.method, body: JSON.parse(init.body) };
    return new Response(
      JSON.stringify({
        id: "abc123def",
        public: false,
        owner: { login: "teamuser" },
        html_url: "https://gist.github.com/teamuser/abc123def",
        files: { "index.html": {} }
      }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    );
  };

  const created = await publishUnlistedGist({
    token: "ghp_test",
    files: { "index.html": "<h1>hi</h1>" },
    description: "Test Writeup",
    fetchImpl: mockFetch
  });

  assert.equal(capturedRequest.method, "POST");
  assert.equal(capturedRequest.body.public, false);
  assert.equal(created.gistxyUrl, "https://gisthost.github.io/?abc123def");

  await publishUnlistedGist({
    token: "ghp_test",
    files: { "index.html": "<h1>v2</h1>" },
    gistId: "https://gist.github.com/teamuser/abc123def",
    fetchImpl: mockFetch
  });
  assert.equal(capturedRequest.method, "PATCH");
  assert.match(capturedRequest.url, /\/gists\/abc123def$/);
});

test("CLI preview and Studio server work end-to-end", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "mp-cli-"));
  const outDir = path.join(tmpDir, "dist");
  const mdPath = path.join(tmpDir, "writeup.md");
  await fs.writeFile(mdPath, "# CLI Smoke\n\n## Step One\n\nHello GistXY.", "utf8");

  await execFileAsync("node", [
    "bin/writeup.js",
    "preview",
    mdPath,
    "--art",
    "courtyard",
    "--author",
    "Kenji Mori",
    "--out",
    outDir
  ]);

  const indexHtml = await fs.readFile(path.join(outDir, "index.html"), "utf8");
  assert.match(indexHtml, /CLI Smoke/);
  assert.match(indexHtml, /Kenji Mori/);
  assert.match(indexHtml, /data:image\/webp;base64,/);

  const server = createStudioServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  const statusRes = await fetch(`http://127.0.0.1:${port}/api/auth/me`);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.headers.get("cache-control"), "no-store");
  assert.equal(statusRes.headers.get("x-content-type-options"), "nosniff");
  const authInfo = await statusRes.json();
  assert.equal(authInfo.authenticated, false);

  const csrfRes = await fetch(`http://127.0.0.1:${port}/api/publish`, {
    method: "POST",
    headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
    body: "{}"
  });
  assert.equal(csrfRes.status, 403);

  const gistsRes = await fetch(`http://127.0.0.1:${port}/api/gists`);
  assert.equal(gistsRes.status, 200);
  const gistsData = await gistsRes.json();
  assert.deepEqual(gistsData.gists, []);

  const badViewRes = await fetch(`http://127.0.0.1:${port}/v/not-a-gist-id`);
  assert.equal(badViewRes.status, 400);

  const unauthDelRes = await fetch(`http://127.0.0.1:${port}/api/gists/0123456789abcdef0123456789abcdef`, {
    method: "DELETE"
  });
  assert.equal(unauthDelRes.status, 401);

  const pageRes = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.headers.get("x-frame-options"), "DENY");
  assert.ok(pageRes.headers.get("content-security-policy"));
  const pageText = await pageRes.text();
  assert.match(pageText, /H3ap Press/);
  assert.match(pageText, /Sign in with GitHub/);

  const uploadRes = await fetch(`http://127.0.0.1:${port}/upload`);
  assert.equal(uploadRes.status, 200);
  const uploadSlashRes = await fetch(`http://127.0.0.1:${port}/upload/`, { redirect: "manual" });
  assert.equal(uploadSlashRes.status, 302);
  assert.equal(uploadSlashRes.headers.get("location"), "/upload");
  const trailingApiRes = await fetch(`http://127.0.0.1:${port}/api/auth/me/`);
  assert.equal(trailingApiRes.status, 200);
  const trailingApiJson = await trailingApiRes.json();
  assert.equal(trailingApiJson.authenticated, false);
  const writeupsRes = await fetch(`http://127.0.0.1:${port}/writeups`);
  assert.equal(writeupsRes.status, 200);

  const hugeBody = JSON.stringify({ token: "x".repeat(16 * 1024 * 1024) });
  const oversizedRes = await fetch(`http://127.0.0.1:${port}/api/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: hugeBody
  });
  assert.equal(oversizedRes.status, 413);
  const oversizedJson = await oversizedRes.json();
  assert.match(oversizedJson.error, /Payload too large/);

  const samplePayload = {
    files: { "index.html": "<script>alert(1)</script><h1>Writeup</h1>" },
    description: "Exploit notes",
    gistId: null
  };
  const gzipped = zlib.gzipSync(Buffer.from(JSON.stringify(samplePayload), "utf8"));
  const decodedGz = decodePublishPayload({ gzipB64: gzipped.toString("base64") });
  assert.deepEqual(decodedGz, samplePayload);

  const b64 = Buffer.from(JSON.stringify(samplePayload), "utf8").toString("base64");
  assert.deepEqual(decodePublishPayload({ payloadB64: b64 }), samplePayload);
  assert.throws(() => decodePublishPayload({ gzipB64: "not-valid-gzip" }), (err) => err.status === 400);

  server.close();
  await fs.rm(tmpDir, { recursive: true, force: true });
});
