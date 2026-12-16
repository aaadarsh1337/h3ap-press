# H3ap Press

Render `.md` writeups (with inline images) into minimalist pitch-black & crimson HTML pages and publish them as **unlisted (secret) GitHub Gists** viewed via **GistXY** (`https://gist.gistxy.com/<user>/<gist_id>`).

## Quick Start

```bash
npm install
npm run studio
# Open http://127.0.0.1:4178
```

## Hosting

Published writeups live on GitHub Gist (unlisted) and render on GistXY. The H3ap Press web app supports two hosting modes:

1. **Node Host (`src/server.js`) — Persistent GitHub Login**:
   - Host on Railway, Render, Fly.io, or an internal server (`node src/server.js`).
   - Set `GITHUB_CLIENT_ID` (+ `GITHUB_CLIENT_SECRET` for OAuth Web Flow, or enable Device Flow) in `.env` (see [.env.example](.env.example)).
   - Sessions use signed `HttpOnly` cookies so refreshes stay logged in and tokens never touch browser JS.
2. **GitHub Pages / Static Host (`public/`)**:
   - Enable **Settings → Pages → GitHub Actions** using [.github/workflows/deploy-studio.yml](.github/workflows/deploy-studio.yml).
   - Because static hosting has no backend cookie store, tokens stay in `sessionStorage` for the open tab (survives page refreshes, clears when the tab closes).

## How Author Names Work

Author identity resolves in priority order:

1. **Markdown frontmatter** (`author`, `author_handle`, `author_role`, `seal`, `accent`) or the **Author** field in the Upload editor.
2. **Team Roster (`public/authors.json`)**: Optional JSON array mapping teammate names/handles to custom seals, roles, and signature colors:
   ```json
   [
     { "id": "alice", "name": "Alice", "handle": "@alice", "role": "PWN", "seal": "堆", "accent": "#E11D2E" }
   ]
   ```
3. **Signed-in GitHub Account**: Automatically populates your GitHub name and `@handle` if no author is specified.
4. **Deterministic Fallback**: Any typed author name automatically gets initials (`AC`) and a deterministic accent color from the crimson/monochrome palette.

### Frontmatter Reference

```yaml
---
title: "Writeup Title"
subtitle: "Optional short summary"
author: "Alice"
art: "hero" # hero | blade | courtyard | rooftop | monolith | none
tags: [pwn, kernel]
---
```

## CLI Usage

```bash
# Render locally (inlines referenced relative images)
node bin/writeup.js preview post.md --art blade --out ./dist

# Publish unlisted Gist (uses GITHUB_TOKEN from env or .env)
node bin/writeup.js publish post.md

# Bundle multiple writeups into a multi-author folio
node bin/writeup.js publish post1.md post2.md --title "H3ap Dispatch"

# Update an existing Gist
node bin/writeup.js publish post.md --update <gist_id>
```
