import { escapeHtml } from "./parser-core.js";
import { resolveAuthor } from "./authors.js";

function buildStylesCss() {
  return `/* ==========================================================================
   H3AP PRESS · Minimalist Pitch-Black & Crimson Reader
   ========================================================================== */

:root {
  --bg: #000000;
  --surface: #070709;
  --author-accent: #e11d2e;
  --red: #e11d2e;
  --red-bright: #ff2e43;
  --text: #e4e4e7;
  --text-strong: #ffffff;
  --muted: #8b8b95;
  --faint: #52525b;
  --line: rgba(255, 255, 255, 0.08);

  --font-display: "Bebas Neue", Impact, sans-serif;
  --font-sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-serif: "Playfair Display", Georgia, serif;
  --font-mono: "Courier Prime", ui-monospace, SFMono-Regular, Menlo, monospace;
  --font-jp: "Noto Serif JP", serif;

  --content-width: 100%;
  --shell-width: 860px;
  --gutter: clamp(1.25rem, 3.5vw, 2.75rem);
}

*, *::before, *::after {
  box-sizing: border-box;
}

:root {
  color-scheme: dark;
}

::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: #000000;
}

::-webkit-scrollbar-thumb {
  background: #222229;
  border-radius: 4px;
  border: 2px solid #000000;
}

::-webkit-scrollbar-thumb:hover {
  background: var(--author-accent, #e11d2e);
}

::-webkit-scrollbar-corner {
  background: #000000;
}

@supports not selector(::-webkit-scrollbar) {
  * {
    scrollbar-width: thin;
    scrollbar-color: #222229 #000000;
  }
}

html {
  scroll-behavior: smooth;
  background: var(--bg);
  color: var(--text);
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  overflow-x: clip;
}

body {
  margin: 0;
  width: 100%;
  max-width: 100%;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: clamp(15.5px, 0.25vw + 14.5px, 19px);
  line-height: 1.72;
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
  overflow-x: clip;
}

.reader-layout {
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
}

.toc-box {
  display: none;
}

.toc-box-label {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--red-bright);
  margin-bottom: 0.75rem;
}

.page-frame {
  max-width: var(--shell-width);
  width: 100%;
  margin: 0 auto;
  background: #040406;
  min-height: 100vh;
  overflow-x: clip;
}

@media (min-width: 960px) {
  body {
    padding: 2rem 1.5rem 3.5rem;
  }

  .page-frame {
    min-height: calc(100vh - 5.5rem);
    border: 1px solid rgba(255, 255, 255, 0.11);
    border-radius: 6px;
    overflow: clip;
    box-shadow: 0 24px 80px rgba(0, 0, 0, 0.85);
  }
}

@media (min-width: 1160px) {
  .reader-layout.has-toc {
    display: grid;
    grid-template-columns: 220px minmax(0, var(--shell-width));
    justify-content: center;
    align-items: start;
    column-gap: clamp(2.75rem, 5vw, 5rem);
    padding-left: clamp(0rem, 2vw, 2rem);
  }

  .reader-layout.has-toc .toc-box {
    display: block;
    grid-column: 1;
    width: 100%;
    position: sticky;
    top: 2rem;
    padding: 1rem 1.1rem;
    background: #040406;
    border: 1px solid rgba(255, 255, 255, 0.11);
    border-radius: 6px;
    max-height: calc(100vh - 4rem);
    overflow-y: auto;
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.75);
  }

  .reader-layout.has-toc .page-frame {
    grid-column: 2;
    margin: 0;
  }
}

::selection {
  background: rgba(225, 29, 46, 0.35);
  color: #ffffff;
}

a {
  color: var(--text-strong);
  text-decoration: underline;
  text-decoration-color: rgba(225, 29, 46, 0.5);
  text-underline-offset: 4px;
  transition: color 0.15s ease, text-decoration-color 0.15s ease;
}

a:hover {
  color: var(--red-bright);
  text-decoration-color: var(--red-bright);
}

button {
  font: inherit;
  color: inherit;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}

/* Razor-thin Scroll Progress */
.scroll-progress {
  position: fixed;
  top: 0;
  left: 0;
  width: 0%;
  height: 2px;
  background: var(--author-accent);
  z-index: 100;
  transition: background-color 0.25s ease;
}

.splice-flash {
  position: fixed;
  inset: 0;
  z-index: 95;
  pointer-events: none;
  opacity: 0;
}

.splice-flash.is-splicing {
  animation: filmSplice 0.34s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes filmSplice {
  0% { opacity: 0.14; background-color: var(--red); }
  100% { opacity: 0; }
}

.writeup-hero,
.writeup-article {
  transition: opacity 0.26s cubic-bezier(0.16, 1, 0.3, 1), transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
}

body.is-switching .writeup-hero,
body.is-switching .writeup-article {
  opacity: 0.45;
  transform: translateY(4px);
}

/* ==========================================================================
   QUIET MINIMAL TOP BAR
   ========================================================================== */
.site-header {
  position: sticky;
  top: 0;
  z-index: 80;
  padding: 0.9rem var(--gutter);
  background: rgba(4, 4, 6, 0.88);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--line);
}

.header-inner {
  max-width: var(--shell-width);
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  text-decoration: none;
}

.brand-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--author-accent);
  flex-shrink: 0;
  box-shadow: 0 0 10px var(--author-accent);
  transition: background-color 0.25s ease;
}

.brand-name {
  font-size: 0.96rem;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-author {
  font-family: var(--font-mono);
  font-size: 0.84rem;
  color: var(--muted);
  flex-shrink: 0;
}

/* ==========================================================================
   HERO HEADER (CLEAN BLACK + SUBTLE ART)
   ========================================================================== */
.writeup-hero {
  position: relative;
  overflow: hidden;
  padding: clamp(2.2rem, 4.5vw, 3.2rem) var(--gutter) clamp(1.85rem, 3.8vw, 2.5rem);
  background: #040406;
  border-bottom: 1px solid var(--line);
}

.hero-backdrop {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 72%;
  z-index: 1;
  pointer-events: none;
}

.hero-art {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.9;
  display: block;
  transition: opacity 0.45s ease, transform 0.65s cubic-bezier(0.16, 1, 0.3, 1);
}

.hero-fade {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, #040406 0%, rgba(4, 4, 6, 0.78) 26%, rgba(4, 4, 6, 0.12) 60%, rgba(4, 4, 6, 0.52) 100%),
    linear-gradient(180deg, rgba(4, 4, 6, 0.45) 0%, transparent 24%, rgba(4, 4, 6, 0.72) 86%, #040406 100%);
}

@media (min-width: 1920px) {
  :root {
    --shell-width: 960px;
  }
}

@media (max-width: 640px) {
  .site-header {
    padding: 0.75rem var(--gutter);
  }

  .header-author {
    max-width: 42%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .writeup-hero {
    padding: 1.75rem var(--gutter) 1.5rem;
  }

  .writeup-title {
    font-size: clamp(1.65rem, 6.5vw, 2.2rem);
  }

  .writeup-subtitle {
    font-size: 1rem;
  }

  .reader-shell {
    padding: 1.4rem var(--gutter) 2.5rem;
  }

  .chapter-heading {
    margin: 1.9rem 0 0.7rem;
    font-size: 1.32rem;
  }

  .code-frame pre {
    padding: 0.65rem 0.8rem 0.85rem;
    font-size: 0.82rem;
  }

  .img-lightbox {
    padding: 0.75rem;
  }
}

@media (max-width: 760px) {
  .hero-backdrop {
    width: 100%;
    opacity: 0.42;
  }

  .hero-fade {
    background:
      linear-gradient(90deg, rgba(4, 4, 6, 0.92) 0%, rgba(4, 4, 6, 0.7) 60%, rgba(4, 4, 6, 0.42) 100%),
      linear-gradient(180deg, rgba(4, 4, 6, 0.5) 0%, transparent 24%, #040406 100%);
  }
}

.hero-inner {
  position: relative;
  z-index: 3;
  max-width: var(--shell-width);
  margin: 0 auto;
  min-width: 0;
}

.hero-copy {
  max-width: min(100%, 66ch);
  min-width: 0;
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
  margin-bottom: 0.85rem;
  font-family: var(--font-mono);
  font-size: 0.86rem;
  color: var(--muted);
}

.author-mark {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--text-strong);
}

.author-seal {
  display: inline-grid;
  place-items: center;
  min-width: 20px;
  height: 20px;
  padding: 0 0.3rem;
  background: var(--author-accent);
  color: #ffffff;
  font-family: var(--font-jp);
  font-size: 0.68rem;
  font-weight: 700;
  border-radius: 2px;
  transition: background-color 0.25s ease;
}

.meta-sep {
  color: var(--faint);
}

.writeup-title {
  margin: 0 0 0.75rem;
  font-family: var(--font-sans);
  font-weight: 700;
  font-size: clamp(2.15rem, 4.4vw, 3.1rem);
  line-height: 1.12;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
  color: var(--text-strong);
}

.writeup-subtitle {
  margin: 0 0 1.15rem;
  max-width: 58ch;
  font-size: 1.14rem;
  line-height: 1.56;
  overflow-wrap: anywhere;
  color: var(--muted);
}

.hero-accent-bar {
  width: 36px;
  height: 2px;
  background: var(--author-accent);
  transition: background-color 0.25s ease;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-top: 1.1rem;
}

.tag-chip {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--faint);
}

/* ==========================================================================
   MINIMAL MULTI-AUTHOR FOLIO SWITCHER
   ========================================================================== */
.folio-bar {
  padding: 0.75rem var(--gutter) 1.25rem;
  border-bottom: 1px solid var(--line);
}

.folio-inner {
  max-width: var(--shell-width);
  margin: 0 auto;
}

.folio-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  margin-bottom: 0.85rem;
}

.folio-kicker {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--muted);
}

.folio-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 1.1rem;
}

.filter-pill {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--faint);
  padding-bottom: 0.2rem;
  border-bottom: 1.5px solid transparent;
  transition: color 0.15s ease, border-color 0.15s ease;
}

.filter-pill:hover,
.filter-pill.is-active {
  color: var(--text-strong);
  border-bottom-color: var(--pill-accent, var(--red));
}

.reel-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.reel-item {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem 1.25rem;
  padding: 0.55rem 0.75rem;
  text-align: left;
  border-left: 2px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.reel-item:hover {
  background: var(--surface);
}

.reel-item.is-active {
  border-left-color: var(--reel-accent, var(--red));
  background: var(--surface);
}

.reel-main {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  min-width: 0;
}

.reel-num {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--reel-accent, var(--red));
}

.reel-title {
  font-size: 0.92rem;
  font-weight: 500;
  color: var(--text-strong);
}

.reel-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--muted);
}

.reel-seal-dot {
  color: var(--reel-accent, var(--red));
  font-family: var(--font-jp);
}

/* ==========================================================================
   READING WORKSPACE
   ========================================================================== */
.reader-shell {
  width: 100%;
  max-width: 100%;
  padding: 2rem var(--gutter) 3.5rem;
  overflow-x: clip;
}

.article-column {
  min-width: 0;
  max-width: 100%;
  width: 100%;
}

.toc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.toc-link {
  display: flex;
  gap: 0.55rem;
  font-size: 0.86rem;
  line-height: 1.42;
  color: var(--faint);
  text-decoration: none;
  transition: color 0.15s ease;
}

.toc-link.is-sub {
  padding-left: 1.35rem;
  font-size: 0.8rem;
}

.toc-link:hover,
.toc-link.is-active {
  color: var(--text-strong);
}

.toc-link.is-active .toc-num {
  color: var(--red-bright);
}

.toc-num {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: var(--muted);
  flex-shrink: 0;
}

.mobile-toc {
  margin-bottom: 1.75rem;
  padding: 0.7rem 0.95rem;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.02);
}

@media (min-width: 1160px) {
  .mobile-toc {
    display: none;
  }
}

.mobile-toc summary {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  color: var(--muted);
  cursor: pointer;
}

.mobile-toc .toc-list {
  margin-top: 0.75rem;
}

/* ==========================================================================
   WRITEUP PROSE (NO CLUTTER, CLEAN RHYTHM)
   ========================================================================== */
.writeup-article {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
}

.writeup-article img {
  display: block;
  max-width: 100%;
  height: auto;
}

.writeup-article > *:first-child {
  margin-top: 0;
}

.writeup-article p {
  margin: 0 0 1.15rem;
  overflow-wrap: anywhere;
}

.writeup-article strong {
  color: var(--text-strong);
  font-weight: 600;
}

.writeup-article em {
  color: #fca5a5;
}

.chapter-heading {
  display: flex;
  align-items: baseline;
  gap: 0.65rem;
  margin: 2.4rem 0 0.85rem;
  font-family: var(--font-sans);
  font-weight: 600;
  font-size: 1.56rem;
  line-height: 1.28;
  letter-spacing: -0.015em;
  color: var(--text-strong);
  scroll-margin-top: 4.5rem;
}

.sec-num {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  font-weight: 400;
  color: var(--author-accent);
  flex-shrink: 0;
}

.sec-anchor {
  font-family: var(--font-mono);
  font-size: 0.85rem;
  color: var(--faint);
  text-decoration: none;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.sec-title {
  min-width: 0;
  overflow-wrap: anywhere;
}

.chapter-heading:hover .sec-anchor,
.sub-heading:hover .sec-anchor {
  opacity: 1;
}

.sub-heading {
  margin: 1.75rem 0 0.65rem;
  font-family: var(--font-sans);
  font-weight: 600;
  font-size: 1.26rem;
  line-height: 1.35;
  color: var(--text-strong);
  scroll-margin-top: 4.5rem;
}

.writeup-article h4 {
  margin: 1.5rem 0 0.6rem;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--red-bright);
}

.writeup-article ul,
.writeup-article ol {
  margin: 0 0 1.4rem;
  padding-left: 1.35rem;
}

.writeup-article li {
  margin-bottom: 0.45rem;
}

.writeup-article li::marker {
  color: var(--author-accent);
}

.writeup-article hr {
  border: 0;
  border-top: 1px solid var(--line);
  margin: 2.75rem 0;
}

/* Inline Code */
.writeup-article :not(pre) > code {
  font-family: var(--font-mono);
  font-size: 0.86em;
  padding: 0.12rem 0.36rem;
  background: rgba(255, 255, 255, 0.06);
  color: #fda4af;
  border-radius: 3px;
}

/* Code Blocks */
.code-frame {
  margin: 1.4rem 0;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  background: var(--surface);
  border-left: 2px solid var(--author-accent);
  border-radius: 2px;
}

.code-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.45rem 1rem 0;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  color: var(--faint);
}

.code-copy {
  color: var(--faint);
  transition: color 0.15s ease;
}

.code-frame:hover .code-copy,
.code-copy:hover {
  color: var(--text-strong);
}

.code-frame pre {
  margin: 0;
  padding: 0.75rem 1rem 1rem;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: 0.9rem;
  line-height: 1.64;
  color: var(--text);
}

/* Quotes & Callouts */
.editorial-quote {
  margin: 1.85rem 0;
  padding-left: 1.15rem;
  border-left: 2px solid var(--red);
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 1.12rem;
  line-height: 1.62;
  color: var(--text-strong);
}

.editorial-quote p:last-child {
  margin-bottom: 0;
}

.callout {
  margin: 1.65rem 0;
  padding: 0.85rem 1.1rem;
  background: var(--surface);
  border-left: 2px solid var(--red);
}

.callout-label {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  letter-spacing: 0.1em;
  color: var(--red-bright);
  margin-bottom: 0.3rem;
}

.callout-body p:last-child {
  margin-bottom: 0;
}

/* Inline Figures (Unboxed & Clean) */
.md-figure {
  margin: 1.55rem 0;
  max-width: 100%;
}

.md-inline-img {
  display: block;
  width: auto;
  max-width: 100%;
  max-height: 75vh;
  height: auto;
  margin: 0 auto;
  border-radius: 3px;
  cursor: zoom-in;
}

.md-figcaption {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.55rem;
  margin-top: 0.6rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--faint);
}

.fig-tag {
  color: var(--red-bright);
}

/* Tables */
.table-wrap {
  margin: 1.75rem 0;
  max-width: 100%;
  min-width: 0;
  overflow-x: auto;
}

.spec-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.spec-table th,
.spec-table td {
  padding: 0.65rem 0.75rem;
  text-align: left;
  border-bottom: 1px solid var(--line);
}

.spec-table th {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 400;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
  border-bottom-color: rgba(225, 29, 46, 0.35);
}

/* Highlight.js Pitch-Black & Crimson Syntax Theme */
.hljs { background: transparent; color: #e4e4e7; }
.hljs-comment, .hljs-quote { color: #71717a; font-style: italic; }
.hljs-keyword, .hljs-selector-tag, .hljs-subst { color: #ff3b4e; }
.hljs-string, .hljs-doctag, .hljs-addition { color: #fda4af; }
.hljs-number, .hljs-literal, .hljs-variable, .hljs-template-variable { color: #fb7185; }
.hljs-title, .hljs-section, .hljs-name, .hljs-selector-id, .hljs-selector-class { color: #ffffff; font-weight: 600; }
.hljs-type, .hljs-built_in, .hljs-attribute { color: #d4d4d8; }
.hljs-deletion { color: #e11d2e; }

/* ==========================================================================
   LIGHTBOX
   ========================================================================== */
.img-lightbox {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: grid;
  place-items: center;
  padding: 2rem;
  background: rgba(0, 0, 0, 0.92);
  backdrop-filter: blur(10px);
  cursor: zoom-out;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.24s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.24s ease;
}

.img-lightbox.is-open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}

.img-lightbox img {
  max-width: min(94vw, 1280px);
  max-height: 86vh;
  border-radius: 3px;
  transform: scale(0.96);
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}

.img-lightbox.is-open img {
  transform: scale(1);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}

.img-lightbox-cap {
  margin-top: 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--muted);
  text-align: center;
}

/* ==========================================================================
   QUIET FOOTER
   ========================================================================== */
.retro-footer {
  border-top: 1px solid var(--line);
  padding: 1.5rem var(--gutter);
}

.footer-inner {
  max-width: var(--shell-width);
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--faint);
}

.footer-up {
  color: var(--muted);
  text-decoration: none;
}

.footer-up:hover {
  color: var(--red-bright);
}
`;
}

export function buildRuntimeJs({ isFolio }) {
  return `/* H3AP PRESS · Minimalist Reader Runtime */
(function () {
  const scrollProgress = document.getElementById("scrollProgress");
  const lightbox = document.getElementById("imgLightbox");
  const lightboxImg = document.getElementById("imgLightboxImg");
  const lightboxCap = document.getElementById("imgLightboxCap");

  const updateScroll = () => {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
    if (scrollProgress) scrollProgress.style.width = pct + "%";

    const links = document.querySelectorAll(".toc-link");
    const headings = Array.from(document.querySelectorAll(".writeup-article h2[id], .writeup-article h3[id]"));
    let activeId = null;

    if (headings.length > 0) {
      const atBottom = docHeight > 0 && scrollTop >= docHeight - 40;
      if (atBottom) {
        activeId = headings[headings.length - 1].id;
      } else {
        headings.forEach((h) => {
          if (h.getBoundingClientRect().top <= 150) activeId = h.id;
        });
        if (!activeId) activeId = headings[0].id;
      }
    }

    links.forEach((l) => {
      l.classList.toggle("is-active", activeId && l.getAttribute("href") === "#" + activeId);
    });
  };
  window.addEventListener("scroll", updateScroll, { passive: true });
  updateScroll();

  document.addEventListener("click", async (e) => {
    const copyBtn = e.target.closest("[data-copy-code]");
    if (copyBtn) {
      const pre = copyBtn.closest(".code-frame")?.querySelector("pre code");
      if (pre) {
        try {
          await navigator.clipboard.writeText(pre.textContent || "");
          copyBtn.textContent = "Copied";
        } catch {
          copyBtn.textContent = "Error";
        }
        setTimeout(() => { copyBtn.textContent = "Copy"; }, 1600);
      }
      return;
    }

    const img = e.target.closest("[data-zoomable]");
    if (img && lightbox && lightboxImg) {
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt || "";
      if (lightboxCap) lightboxCap.textContent = img.alt || "";
      lightbox.classList.add("is-open");
      return;
    }

    if (e.target === lightbox || e.target === lightboxImg) {
      lightbox?.classList.remove("is-open");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") lightbox?.classList.remove("is-open");
  });

  ${isFolio ? initFolioScript() : ""}
})();
`;
}

function initFolioScript() {
  return `
  const dataEl = document.getElementById("folioData");
  if (!dataEl) return;
  const folio = JSON.parse(dataEl.textContent || "{}");
  const reels = folio.reels || [];
  const platesEl = document.getElementById("platesData");
  const plates = platesEl ? JSON.parse(platesEl.textContent || "{}") : (window.H3AP_PLATES || {});

  const reelList = document.getElementById("reelList");
  const authorFilters = document.getElementById("authorFilters");
  const spliceFlash = document.getElementById("spliceFlash");

  const heroArt = document.getElementById("heroArt");
  const heroBackdrop = document.getElementById("heroBackdrop");
  const headerTitle = document.getElementById("headerTitle");
  const headerAuthor = document.getElementById("headerAuthor");
  const writeupTitle = document.getElementById("writeupTitle");
  const writeupSubtitle = document.getElementById("writeupSubtitle");
  const bylineSeal = document.getElementById("bylineSeal");
  const bylineName = document.getElementById("bylineName");
  const metaDate = document.getElementById("metaDate");
  const metaRead = document.getElementById("metaRead");
  const tagRow = document.getElementById("tagRow");
  const articleBody = document.getElementById("articleBody");
  const readerLayout = document.getElementById("readerLayout");
  const tocDesktop = document.getElementById("tocDesktop");
  const tocMobile = document.getElementById("tocMobile");
  const footerAuthor = document.getElementById("footerAuthor");

  let activeAuthor = "all";
  let activeSlug = reels[0]?.slug || "";

  function escapeHtmlClient(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderToc(headings) {
    const items = (headings || [])
      .map((h) => {
        const sub = h.depth === 3 ? " is-sub" : "";
        const num = h.num ? '<span class="toc-num">' + h.num + '</span>' : "";
        return '<li><a class="toc-link' + sub + '" href="#' + h.id + '">' + num + '<span>' + escapeHtmlClient(h.text) + '</span></a></li>';
      })
      .join("");
    if (tocDesktop) tocDesktop.innerHTML = items;
    if (tocMobile) tocMobile.innerHTML = items;
    if (readerLayout) readerLayout.classList.toggle("has-toc", (headings || []).length > 0);
    const mobileBox = document.getElementById("mobileTocBox");
    if (mobileBox) mobileBox.style.display = (headings || []).length > 0 ? "" : "none";
  }

  function selectReel(slug, triggerSplice) {
    const reel = reels.find((r) => r.slug === slug) || reels[0];
    if (!reel) return;
    activeSlug = reel.slug;

    if (triggerSplice) {
      document.body.classList.add("is-switching");
      setTimeout(() => document.body.classList.remove("is-switching"), 240);
      if (spliceFlash) {
        spliceFlash.classList.remove("is-splicing");
        void spliceFlash.offsetWidth;
        spliceFlash.classList.add("is-splicing");
      }
    }

    document.documentElement.style.setProperty("--author-accent", reel.author.accent || "#e11d2e");
    if (headerTitle) headerTitle.textContent = reel.title;
    if (headerAuthor) headerAuthor.textContent = reel.author.handle || reel.author.name;
    if (writeupTitle) writeupTitle.textContent = reel.title;

    if (writeupSubtitle) {
      writeupSubtitle.textContent = reel.subtitle || "";
      writeupSubtitle.style.display = reel.subtitle ? "" : "none";
    }

    if (bylineSeal) bylineSeal.textContent = reel.author.seal;
    if (bylineName) bylineName.textContent = reel.author.name;
    if (metaDate) metaDate.textContent = reel.date;
    if (metaRead) metaRead.textContent = reel.readingTime + " min read";
    if (footerAuthor) {
      footerAuthor.textContent = reel.author.seal + " " + reel.author.name + (reel.author.handle ? " · " + reel.author.handle : "");
    }

    if (tagRow) {
      tagRow.innerHTML = (reel.tags || []).map((t) => '<span class="tag-chip">#' + escapeHtmlClient(t.toLowerCase()) + "</span>").join("");
      tagRow.style.display = (reel.tags || []).length ? "" : "none";
    }

    const plate = reel.art && reel.art !== "none" ? plates[reel.art] : null;
    if (heroBackdrop && heroArt) {
      if (plate && plate.dataUri) {
        heroBackdrop.style.display = "";
        heroArt.src = plate.dataUri;
        heroArt.style.objectPosition = plate.objectPosition || "72% 28%";
      } else {
        heroBackdrop.style.display = "none";
      }
    }

    if (articleBody) articleBody.innerHTML = reel.html;
    renderToc(reel.headings || []);
    document.title = reel.title + " · " + reel.author.name;

    if (reelList) {
      reelList.querySelectorAll(".reel-item").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.slug === activeSlug);
      });
    }

    if (window.location.hash !== "#reel=" + activeSlug) {
      history.replaceState(null, "", "#reel=" + encodeURIComponent(activeSlug));
    }
    updateScroll();
  }

  function renderReelList() {
    if (!reelList) return;
    const filtered = activeAuthor === "all" ? reels : reels.filter((r) => r.author.id === activeAuthor);
    reelList.innerHTML = "";
    filtered.forEach((r) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "reel-item" + (r.slug === activeSlug ? " is-active" : "");
      btn.dataset.slug = r.slug;
      btn.style.setProperty("--reel-accent", r.author.accent);
      btn.innerHTML =
        '<span class="reel-main"><span class="reel-num">' + r.reelNum + '</span>' +
        '<span class="reel-title">' + escapeHtmlClient(r.title) + '</span></span>' +
        '<span class="reel-meta"><span class="reel-seal-dot">' + escapeHtmlClient(r.author.seal) + '</span>' +
        '<span>' + escapeHtmlClient(r.author.name) + '</span><span>·</span><span>' + r.readingTime + 'm</span></span>';
      btn.addEventListener("click", () => {
        if (r.slug !== activeSlug) {
          selectReel(r.slug, true);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
      reelList.appendChild(btn);
    });
  }

  if (authorFilters) {
    authorFilters.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeAuthor = pill.dataset.author || "all";
        authorFilters.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("is-active"));
        pill.classList.add("is-active");
        renderReelList();
      });
    });
  }

  const hashMatch = window.location.hash.match(/^#reel=([^&]+)/);
  const initialSlug = hashMatch ? decodeURIComponent(hashMatch[1]) : reels[0]?.slug;
  renderReelList();
  selectReel(initialSlug, false);
  `;
}

function renderTocItemsHtml(headings) {
  return (headings || [])
    .map((h) => {
      const sub = h.depth === 3 ? " is-sub" : "";
      const num = h.num ? `<span class="toc-num">${h.num}</span>` : "";
      return `<li><a class="toc-link${sub}" href="#${escapeHtml(h.id)}">${num}<span>${escapeHtml(h.text)}</span></a></li>`;
    })
    .join("");
}

function buildFaviconDataUri(seal, accent) {
  const ch = escapeHtml((seal || "堆").slice(0, 2));
  const bg = encodeURIComponent(accent || "#E11D2E");
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='2' fill='${bg}'/%3E%3Ctext x='16' y='22' text-anchor='middle' font-size='16' fill='%23FFFFFF' font-family='serif'%3E${encodeURIComponent(ch)}%3C/text%3E%3C/svg%3E`;
}

export function renderWriteupBundle({
  writeups,
  platesByKey = {},
  roster = [],
  fallbackAuthor = null,
  folioTitle = "H3ap Folio",
  inlineAll = false
}) {
  if (!Array.isArray(writeups) || writeups.length === 0) {
    throw new Error("At least one parsed writeup is required to render a bundle.");
  }

  const enriched = writeups.map((doc, idx) => {
    const author = resolveAuthor(doc.meta, roster, fallbackAuthor);
    const artKey =
      doc.meta.art && doc.meta.art !== "none" && platesByKey[doc.meta.art]
        ? doc.meta.art
        : doc.meta.art === "none"
          ? "none"
          : platesByKey.hero
            ? "hero"
            : "none";
    return {
      reelNum: String(idx + 1).padStart(2, "0"),
      slug: doc.slug,
      title: doc.meta.title,
      subtitle: doc.meta.subtitle,
      date: doc.meta.date,
      serial: doc.meta.serial || "",
      category: doc.meta.category || "WRITEUP",
      tags: doc.meta.tags || [],
      art: artKey,
      author,
      html: doc.html,
      headings: doc.headings || [],
      wordCount: doc.wordCount,
      readingTime: doc.readingTime
    };
  });

  const isFolio = enriched.length > 1;
  const active = enriched[0];

  const usedPlates = {};
  for (const item of enriched) {
    if (item.art !== "none" && platesByKey[item.art]) {
      usedPlates[item.art] = platesByKey[item.art];
    }
  }
  const hasUsedPlates = Object.keys(usedPlates).length > 0;
  const platesJsContent = `window.H3AP_PLATES = ${JSON.stringify(usedPlates)};\n`;

  const stylesCss = buildStylesCss();
  const appJs = buildRuntimeJs({ isFolio });

  const distinctAuthors = [];
  const seenAuthorIds = new Set();
  for (const r of enriched) {
    if (!seenAuthorIds.has(r.author.id)) {
      seenAuthorIds.add(r.author.id);
      distinctAuthors.push(r.author);
    }
  }

  const initialPlate = active.art !== "none" ? usedPlates[active.art] : null;
  const tocHtml = renderTocItemsHtml(active.headings);
  const hasToc = active.headings.length > 0;

  const folioBarHtml = isFolio
    ? `
  <section class="folio-bar" aria-label="Folio Switcher">
    <div class="folio-inner">
      <div class="folio-controls">
        <div class="folio-kicker">${escapeHtml(folioTitle)} · ${enriched.length} entries</div>
        ${distinctAuthors.length > 1 ? `
        <div class="folio-filters" id="authorFilters" role="tablist" aria-label="Filter by Author">
          <button type="button" class="filter-pill is-active" data-author="all">All</button>
          ${distinctAuthors
            .map(
              (a) =>
                `<button type="button" class="filter-pill" data-author="${escapeHtml(a.id)}" style="--pill-accent:${escapeHtml(a.accent)}">${escapeHtml(a.seal)} ${escapeHtml(a.name)}</button>`
            )
            .join("")}
        </div>` : ""}
      </div>
      <nav class="reel-list" id="reelList" aria-label="Select Writeup"></nav>
    </div>
  </section>`
    : "";

  const heroArtSrc = initialPlate?.dataUri || "";

  const folioDataScript = isFolio
    ? `<script id="folioData" type="application/json">${JSON.stringify({ reels: enriched }).replace(/</g, "\\u003c")}</script>`
    : "";

  const headLinks = inlineAll
    ? `<style>\n${stylesCss}\n</style>`
    : `<link rel="stylesheet" href="styles.css" />`;

  const bodyScripts = inlineAll
    ? `${hasUsedPlates && isFolio ? `<script id="platesData" type="application/json">${JSON.stringify(usedPlates).replace(/</g, "\\u003c")}</script>` : ""}
  ${folioDataScript}
  <script>\n${appJs}\n</script>`
    : `${hasUsedPlates && isFolio ? `<script src="plates-data.js"></script>\n  ` : ""}${folioDataScript}
  <script src="app.js"></script>`;

  const html = `<!DOCTYPE html>
<html lang="en" style="--author-accent:${escapeHtml(active.author.accent)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(active.title)} · ${escapeHtml(active.author.name)}</title>
  <link rel="icon" type="image/svg+xml" href="${buildFaviconDataUri(active.author.seal, active.author.accent)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Courier+Prime:ital,wght@0,400;0,700;1,400&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&family=Noto+Serif+JP:wght@500;700&family=Playfair+Display:ital,wght@0,500;1,400;1,600&display=swap" rel="stylesheet" />
  ${headLinks}
</head>
<body>
  <div class="splice-flash" id="spliceFlash" aria-hidden="true"></div>
  <div class="scroll-progress" id="scrollProgress" aria-hidden="true"></div>

  <div class="reader-layout${hasToc ? " has-toc" : ""}" id="readerLayout">
    <aside class="toc-box" aria-label="Contents">
      <div class="toc-box-label">Contents</div>
      <ol class="toc-list" id="tocDesktop">${tocHtml}</ol>
    </aside>

    <div class="page-frame">
    <header class="site-header" id="siteHeader">
    <div class="header-inner">
      <a href="#top" class="brand">
        <span class="brand-dot" aria-hidden="true"></span>
        <span class="brand-name" id="headerTitle">${escapeHtml(active.title)}</span>
      </a>
      <span class="header-author" id="headerAuthor">${escapeHtml(active.author.handle || active.author.name)}</span>
    </div>
  </header>

  <main id="top">
    ${folioBarHtml}

    <section class="writeup-hero">
      <div class="hero-backdrop" id="heroBackdrop" aria-hidden="true" style="${initialPlate ? "" : "display:none;"}">
        <img src="${escapeHtml(heroArtSrc)}" alt="" class="hero-art" id="heroArt" style="object-position:${escapeHtml(initialPlate?.objectPosition || "72% 28%")}" />
        <div class="hero-fade"></div>
      </div>

      <div class="hero-inner">
        <div class="hero-copy">
          <div class="meta-line">
            <span class="author-mark">
              <span class="author-seal" id="bylineSeal">${escapeHtml(active.author.seal)}</span>
              <span id="bylineName">${escapeHtml(active.author.name)}</span>
            </span>
            <span class="meta-sep">·</span>
            <span id="metaDate">${escapeHtml(active.date)}</span>
            <span class="meta-sep">·</span>
            <span id="metaRead">${active.readingTime} min read</span>
          </div>

          <h1 class="writeup-title" id="writeupTitle">${escapeHtml(active.title)}</h1>
          <p class="writeup-subtitle" id="writeupSubtitle" style="${active.subtitle ? "" : "display:none;"}">${escapeHtml(active.subtitle)}</p>

          <div class="hero-accent-bar" aria-hidden="true"></div>

          <div class="tag-row" id="tagRow" style="${active.tags.length ? "" : "display:none;"}">
            ${active.tags.map((t) => `<span class="tag-chip">#${escapeHtml(t.toLowerCase())}</span>`).join("")}
          </div>
        </div>
      </div>
    </section>

    <div class="reader-shell" id="readerShell">
      <div class="article-column">
        <details class="mobile-toc" id="mobileTocBox" style="${hasToc ? "" : "display:none;"}">
          <summary>Contents</summary>
          <ol class="toc-list" id="tocMobile">${tocHtml}</ol>
        </details>

        <article class="writeup-article" id="articleBody">
          ${active.html}
        </article>
      </div>
    </div>
  </main>

    <footer class="retro-footer">
      <div class="footer-inner">
        <span id="footerAuthor">${escapeHtml(active.author.seal)} ${escapeHtml(active.author.name)}${active.author.handle ? ` · ${escapeHtml(active.author.handle)}` : ""}</span>
        <a href="#top" class="footer-up">↑ Top</a>
      </div>
    </footer>
  </div>
  </div>

  <div class="img-lightbox" id="imgLightbox" role="dialog" aria-modal="true" aria-label="Expanded figure">
    <div>
      <img id="imgLightboxImg" src="" alt="" />
      <div class="img-lightbox-cap" id="imgLightboxCap"></div>
    </div>
  </div>

  ${bodyScripts}
</body>
</html>
`;

  if (inlineAll) {
    return {
      files: { "index.html": html },
      enriched,
      standaloneHtml: html
    };
  }

  const files = {
    "index.html": html,
    "styles.css": stylesCss,
    "app.js": appJs
  };
  if (hasUsedPlates && isFolio) {
    files["plates-data.js"] = platesJsContent;
  }

  return { files, enriched };
}
