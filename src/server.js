import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { deleteGist, fetchGithubUser, publishUnlistedGist, toGistxyUrl } from "../public/lib/gist.js";
import { buildRuntimeJs } from "../public/lib/renderer.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.resolve(ROOT_DIR, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml"
};

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sessions = new Map(); // sid -> { token, user, expiresAt }
const oauthStates = new Map(); // state -> expiresAt
let runtimeSessionSecret = crypto.randomBytes(32).toString("hex");

const BASE_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer"
};

const RUNTIME_SCRIPT_HASHES = [false, true].map((isFolio) => {
  const digest = crypto.createHash("sha256").update(buildRuntimeJs({ isFolio })).digest("base64");
  return `'sha256-${digest}'`;
});

const STUDIO_CSP = [
  "default-src 'self'",
  `script-src 'self' https://cdn.jsdelivr.net ${RUNTIME_SCRIPT_HASHES.join(" ")}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://api.github.com https://cdn.jsdelivr.net",
  "frame-src 'self' blob:",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'"
].join("; ");

function purgeExpiredEntries() {
  const now = Date.now();
  for (const [k, exp] of oauthStates.entries()) {
    if (now > exp) oauthStates.delete(k);
  }
  for (const [sid, sess] of sessions.entries()) {
    if (now > sess.expiresAt) sessions.delete(sid);
  }
}

function getSessionSecret() {
  return process.env.SESSION_SECRET || runtimeSessionSecret;
}

function signValue(val) {
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(val).digest("base64url");
  return `${val}.${sig}`;
}

function verifySignedValue(signed) {
  if (!signed || !signed.includes(".")) return null;
  const idx = signed.lastIndexOf(".");
  const val = signed.slice(0, idx);
  const sig = signed.slice(idx + 1);
  const expected = crypto.createHmac("sha256", getSessionSecret()).update(val).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return val;
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return out;
}

function getSession(req) {
  purgeExpiredEntries();
  const cookies = parseCookies(req);
  const sid = verifySignedValue(cookies.mp_sid);
  if (!sid) return null;
  const sess = sessions.get(sid);
  if (!sess || Date.now() > sess.expiresAt) {
    sessions.delete(sid);
    return null;
  }
  return sess;
}

function createSessionCookieHeader(sid, req) {
  const publicUrl = process.env.PUBLIC_URL || "";
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const isHttps = publicUrl.startsWith("https://") || forwardedProto === "https";
  const parts = [
    `mp_sid=${encodeURIComponent(signValue(sid))}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=604800"
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

function clearSessionCookieHeader() {
  return "mp_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...BASE_SECURITY_HEADERS,
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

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
    // Optional .env
  }
}

async function readUpstreamJson(res, fallbackLabel = "Upstream service") {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${fallbackLabel} returned an unexpected non-JSON response (${res.status}).`);
  }
}

function readJsonBody(req, limitBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limitBytes) {
        settled = true;
        req.pause();
        const err = new Error("Payload too large (max 15 MB). Resize or compress large images and retry.");
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        const err = new Error("Invalid JSON body");
        err.status = 400;
        reject(err);
      }
    });
    req.on("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

export function decodePublishPayload(body) {
  if (body && typeof body.gzipB64 === "string") {
    try {
      const raw = Buffer.from(body.gzipB64, "base64");
      const gunzipped = zlib.gunzipSync(raw, { maxOutputLength: 20 * 1024 * 1024 });
      return JSON.parse(gunzipped.toString("utf8"));
    } catch {
      const err = new Error("Invalid or oversized compressed publish payload.");
      err.status = 400;
      throw err;
    }
  }
  if (body && typeof body.payloadB64 === "string") {
    try {
      const decoded = Buffer.from(body.payloadB64, "base64").toString("utf8");
      return JSON.parse(decoded);
    } catch {
      const err = new Error("Invalid encoded publish payload.");
      err.status = 400;
      throw err;
    }
  }
  return body;
}

function getBaseUrl(req) {
  if (process.env.PUBLIC_URL) {
    return process.env.PUBLIC_URL.replace(/\/+$/, "");
  }
  const rawProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = rawProto === "https" ? "https" : "http";
  const rawHost = String(req.headers.host || "").trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : "127.0.0.1:4178";
  return `${proto}://${safeHost}`;
}

function isOriginAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  return origin === getBaseUrl(req);
}

export function createStudioServer() {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", getBaseUrl(req));
    const rawPath = reqUrl.pathname;
    if ((rawPath === "/upload/" || rawPath === "/writeups/") && req.method === "GET") {
      res.writeHead(302, {
        Location: `${rawPath.slice(0, -1)}${reqUrl.search}`,
        "Cache-Control": "no-store",
        ...BASE_SECURITY_HEADERS
      });
      res.end();
      return;
    }
    const urlPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath;

    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && urlPath.startsWith("/api/") && !isOriginAllowed(req)) {
      return sendJson(res, 403, { error: "Cross-origin request rejected." });
    }

    // 1. Auth status & available login methods
    if ((urlPath === "/api/status" || urlPath === "/api/auth/me") && req.method === "GET") {
      const sess = getSession(req);
      const clientId = process.env.GITHUB_CLIENT_ID || "";
      const clientSecret = process.env.GITHUB_CLIENT_SECRET || "";
      return sendJson(res, 200, {
        authenticated: Boolean(sess),
        user: sess?.user || null,
        hasServerToken: Boolean(process.env.GITHUB_TOKEN),
        authMethods: {
          oauth: Boolean(clientId && clientSecret),
          deviceFlow: Boolean(clientId),
          serverEnvToken: Boolean(process.env.GITHUB_TOKEN)
        }
      });
    }

    // 2. GitHub OAuth Web Flow
    if (urlPath === "/auth/github" && req.method === "GET") {
      const clientId = process.env.GITHUB_CLIENT_ID;
      const clientSecret = process.env.GITHUB_CLIENT_SECRET;
      if (!clientId || !clientSecret) {
        return sendJson(res, 400, { error: "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are not configured." });
      }
      const state = crypto.randomBytes(16).toString("hex");
      oauthStates.set(state, Date.now() + 10 * 60 * 1000);
      const redirectUri = `${getBaseUrl(req)}/auth/github/callback`;
      const ghAuthUrl = new URL("https://github.com/login/oauth/authorize");
      ghAuthUrl.searchParams.set("client_id", clientId);
      ghAuthUrl.searchParams.set("redirect_uri", redirectUri);
      ghAuthUrl.searchParams.set("scope", "gist read:user");
      ghAuthUrl.searchParams.set("state", state);
      res.writeHead(302, { Location: ghAuthUrl.toString() });
      res.end();
      return;
    }

    if (urlPath === "/auth/github/callback" && req.method === "GET") {
      const code = reqUrl.searchParams.get("code");
      const state = reqUrl.searchParams.get("state");
      const exp = oauthStates.get(state);
      oauthStates.delete(state);
      if (!code || !state || !exp || Date.now() > exp) {
        return sendJson(res, 400, { error: "Invalid or expired OAuth state." });
      }
      try {
        const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: process.env.GITHUB_CLIENT_ID,
            client_secret: process.env.GITHUB_CLIENT_SECRET,
            code
          })
        });
        const tokenData = await readUpstreamJson(tokenRes, "GitHub OAuth");
        if (!tokenData.access_token) {
          return sendJson(res, 400, { error: tokenData.error_description || "OAuth exchange failed" });
        }
        const user = await fetchGithubUser(tokenData.access_token);
        const sid = crypto.randomUUID();
        sessions.set(sid, { token: tokenData.access_token, user, expiresAt: Date.now() + SESSION_TTL_MS });
        res.writeHead(302, {
          Location: "/writeups",
          "Cache-Control": "no-store",
          ...BASE_SECURITY_HEADERS,
          "Set-Cookie": createSessionCookieHeader(sid, req)
        });
        res.end();
      } catch (err) {
        sendJson(res, 500, { error: err.message });
      }
      return;
    }

    // 3. GitHub Device Flow (needs only GITHUB_CLIENT_ID)
    if (urlPath === "/api/auth/device/start" && req.method === "POST") {
      const clientId = process.env.GITHUB_CLIENT_ID;
      if (!clientId) {
        return sendJson(res, 400, { error: "GITHUB_CLIENT_ID is not configured on the server." });
      }
      try {
        const ghRes = await fetch("https://github.com/login/device/code", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ client_id: clientId, scope: "gist read:user" })
        });
        const data = await readUpstreamJson(ghRes, "GitHub Device Flow");
        if (!ghRes.ok || data.error) {
          return sendJson(res, 400, { error: data.error_description || data.error || "Device flow failed" });
        }
        return sendJson(res, 200, data);
      } catch (err) {
        return sendJson(res, 500, { error: err.message });
      }
    }

    if (urlPath === "/api/auth/device/poll" && req.method === "POST") {
      const clientId = process.env.GITHUB_CLIENT_ID;
      if (!clientId) return sendJson(res, 400, { error: "GITHUB_CLIENT_ID not configured" });
      try {
        const body = await readJsonBody(req);
        const ghRes = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: clientId,
            device_code: body.device_code,
            grant_type: "urn:ietf:params:oauth:grant-type:device_code"
          })
        });
        const data = await readUpstreamJson(ghRes, "GitHub OAuth token exchange");
        if (data.access_token) {
          const user = await fetchGithubUser(data.access_token);
          const sid = crypto.randomUUID();
          sessions.set(sid, { token: data.access_token, user, expiresAt: Date.now() + SESSION_TTL_MS });
          return sendJson(
            res,
            200,
            { authenticated: true, user },
            { "Set-Cookie": createSessionCookieHeader(sid, req) }
          );
        }
        return sendJson(res, 200, { authenticated: false, error: data.error || "authorization_pending" });
      } catch (err) {
        return sendJson(res, 500, { error: err.message });
      }
    }

    // 4. Token Login stored in HttpOnly session cookie (never stored in browser localStorage)
    if (urlPath === "/api/auth/token" && req.method === "POST") {
      try {
        const body = await readJsonBody(req);
        const token = String(body.token || "").trim();
        if (!token) return sendJson(res, 400, { error: "Token is required." });
        const user = await fetchGithubUser(token);
        const sid = crypto.randomUUID();
        sessions.set(sid, { token, user, expiresAt: Date.now() + SESSION_TTL_MS });
        return sendJson(
          res,
          200,
          { authenticated: true, user },
          { "Set-Cookie": createSessionCookieHeader(sid, req) }
        );
      } catch (err) {
        return sendJson(res, err.status || 401, { error: err.message || "Invalid GitHub token" });
      }
    }

    if (urlPath === "/api/auth/logout" && req.method === "POST") {
      const cookies = parseCookies(req);
      const sid = verifySignedValue(cookies.mp_sid);
      if (sid) sessions.delete(sid);
      return sendJson(res, 200, { authenticated: false }, { "Set-Cookie": clearSessionCookieHeader() });
    }

    // 5. List ONLY the signed-in user's own writeup gists (never expose a shared server token's gists)
    if (urlPath === "/api/gists" && req.method === "GET") {
      const sess = getSession(req);
      if (!sess?.token) {
        return sendJson(res, 200, { authenticated: false, gists: [] });
      }
      const token = sess.token;
      try {
        const ghRes = await fetch("https://api.github.com/gists?per_page=30", {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28"
          }
        });
        if (!ghRes.ok) {
          return sendJson(res, ghRes.status, { error: "Failed to fetch Gists from GitHub." });
        }
        const rawGists = await readUpstreamJson(ghRes, "GitHub Gists API");
        const gists = rawGists
          .filter((g) => g.files && g.files["index.html"])
          .map((g) => ({
            id: g.id,
            description: g.description || "Untitled Writeup",
            public: Boolean(g.public),
            updatedAt: g.updated_at,
            gistUrl: g.html_url,
            gistxyUrl: toGistxyUrl(g.html_url),
            files: Object.keys(g.files)
          }));
        return sendJson(res, 200, { authenticated: Boolean(sess), gists });
      } catch (err) {
        return sendJson(res, 500, { error: err.message });
      }
    }

    // 5b. Delete a Gist belonging strictly to the signed-in user
    if (urlPath.startsWith("/api/gists/") && req.method === "DELETE") {
      const sess = getSession(req);
      if (!sess?.token) {
        return sendJson(res, 401, { error: "Please sign in with GitHub first." });
      }
      const gistId = urlPath.slice("/api/gists/".length).replace(/\/+$/, "");
      try {
        const result = await deleteGist({ token: sess.token, gistId });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message || "Delete failed" });
      }
    }

    // 6. Publish unlisted Gist using HttpOnly session token or server .env token
    if (urlPath === "/api/publish" && req.method === "POST") {
      try {
        const sess = getSession(req);
        const token = sess?.token || process.env.GITHUB_TOKEN;
        if (!token) {
          return sendJson(res, 401, { error: "Please sign in with GitHub before publishing." });
        }
        const rawBody = await readJsonBody(req);
        const body = decodePublishPayload(rawBody);
        const result = await publishUnlistedGist({
          token,
          files: body.files,
          description: body.description,
          gistId: body.gistId || null
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.status || 500, { error: err.message || "Publish failed" });
      }
    }

    // 7. Sandboxed unlisted Gist viewer fallback (/v/<gist_id>)
    if (urlPath.startsWith("/v/") && req.method === "GET") {
      const gistId = urlPath.slice(3).replace(/\/+$/, "");
      if (!/^[a-f0-9]{16,64}$/i.test(gistId)) {
        return sendJson(res, 400, { error: "Invalid Gist ID." });
      }
      try {
        const ghRes = await fetch(`https://api.github.com/gists/${gistId}`, {
          headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
        });
        if (!ghRes.ok) {
          res.writeHead(ghRes.status, BASE_SECURITY_HEADERS);
          res.end("Writeup not found.");
          return;
        }
        const gist = await ghRes.json();
        const files = gist.files || {};
        const readGistFile = async (name) => {
          const f = files[name];
          if (!f) return "";
          if (f.truncated && f.raw_url) {
            const rawRes = await fetch(f.raw_url);
            return rawRes.ok ? rawRes.text() : f.content || "";
          }
          return f.content || "";
        };

        let html = await readGistFile("index.html");
        if (!html) {
          res.writeHead(404, BASE_SECURITY_HEADERS);
          res.end("No index.html in this Gist.");
          return;
        }

        // Inline sibling assets if this Gist was published as multi-file
        if (files["styles.css"]) {
          const css = await readGistFile("styles.css");
          html = html.replace('<link rel="stylesheet" href="styles.css" />', () => `<style>\n${css}\n</style>`);
        }
        if (files["plates-data.js"]) {
          const platesJs = await readGistFile("plates-data.js");
          html = html.replace('<script src="plates-data.js"></script>', () => `<script>\n${platesJs}\n</script>`);
        }
        if (files["app.js"]) {
          const appJs = await readGistFile("app.js");
          html = html.replace('<script src="app.js"></script>', () => `<script>\n${appJs}\n</script>`);
        }

        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": "sandbox allow-scripts",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer"
        });
        res.end(html);
        return;
      } catch {
        res.writeHead(502, BASE_SECURITY_HEADERS);
        res.end("Failed to load writeup.");
        return;
      }
    }

    // 8. Static Studio files & clean SPA routes
    const spaRoutes = new Set(["/", "/upload", "/writeups"]);
    const relPath = spaRoutes.has(urlPath) ? "index.html" : urlPath.replace(/^\/+/, "");
    const safeTarget = path.resolve(PUBLIC_DIR, relPath);
    if (!safeTarget.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    try {
      const data = await fs.readFile(safeTarget);
      const ext = path.extname(safeTarget).toLowerCase();
      const headers = {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        ...BASE_SECURITY_HEADERS
      };
      if (ext === ".html") {
        headers["Content-Security-Policy"] = STUDIO_CSP;
      }
      res.writeHead(200, headers);
      res.end(data);
    } catch {
      res.writeHead(404, BASE_SECURITY_HEADERS);
      res.end("Not found");
    }
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  await loadDotEnv();
  const port = Number(process.env.PORT || 4178);
  const host = process.env.HOST || "0.0.0.0";
  const server = createStudioServer();
  server.listen(port, host, () => {
    console.log(`H3ap Press running at http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`);
  });
}
