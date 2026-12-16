/**
 * Convert a standard GitHub Gist URL into a live GistHost viewer URL.
 * Example: https://gist.github.com/alice/abc123 -> https://gisthost.github.io/?abc123
 */
export function toGistHostUrl(gistHtmlUrl) {
  const raw = String(gistHtmlUrl || "").trim();
  if (!raw) return "";
  const match = raw.match(/\/([a-f0-9]+)(?:[/?#].*)?$/i);
  if (match) {
    return `https://gisthost.github.io/?${match[1]}`;
  }
  return raw;
}

export const toGistxyUrl = toGistHostUrl;

async function parseJsonResponse(res, context) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${context} returned non-JSON response (${res.status}). Please retry.`);
  }
}

/**
 * Fetch the authenticated GitHub user profile for automatic author attribution.
 */
export async function fetchGithubUser(token, fetchImpl = globalThis.fetch) {
  if (!token) throw new Error("GitHub token is required.");
  const res = await fetchImpl("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.trim()}`,
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub auth check failed (${res.status}): ${text}`);
  }
  const data = await parseJsonResponse(res, "GitHub user profile");
  return {
    login: data.login,
    name: data.name || data.login,
    handle: `@${data.login}`,
    avatarUrl: data.avatar_url
  };
}

/**
 * Create a new unlisted (secret) GitHub Gist (`public: false`) or update an existing Gist.
 */
export async function publishUnlistedGist({
  token,
  files,
  description = "H3ap Press Writeup",
  gistId = null,
  fetchImpl = globalThis.fetch
}) {
  if (!token || !String(token).trim()) {
    throw new Error("Missing GitHub token (requires `gist` scope).");
  }
  if (!files || typeof files !== "object" || Object.keys(files).length === 0) {
    throw new Error("No files provided to publish.");
  }

  const gistFiles = {};
  for (const [filename, content] of Object.entries(files)) {
    if (content != null && String(content).length > 0) {
      gistFiles[filename] = { content: String(content) };
    }
  }

  const cleanId = gistId ? String(gistId).trim().replace(/^.*\/([a-f0-9]+)$/i, "$1") : null;
  const endpoint = cleanId
    ? `https://api.github.com/gists/${encodeURIComponent(cleanId)}`
    : "https://api.github.com/gists";
  const method = cleanId ? "PATCH" : "POST";

  const payload = cleanId
    ? { description, files: gistFiles }
    : { description, public: false, files: gistFiles };

  const res = await fetchImpl(endpoint, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${String(token).trim()}`,
      "X-GitHub-Api-Version": "2022-11-28"
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`GitHub Gist API error (${res.status}): ${errBody}`);
  }

  const data = await parseJsonResponse(res, "GitHub Gist publish");
  const gistUrl = data.html_url;
  const gistxyUrl = toGistxyUrl(gistUrl);

  return {
    id: data.id,
    public: Boolean(data.public),
    owner: data.owner?.login || "",
    gistUrl,
    gistxyUrl,
    files: Object.keys(data.files || {})
  };
}

/**
 * Permanently delete a Gist owned by the authenticated user.
 */
export async function deleteGist({ token, gistId, fetchImpl = globalThis.fetch }) {
  if (!token || !String(token).trim()) {
    throw new Error("Missing GitHub token.");
  }
  const cleanId = String(gistId || "").trim().replace(/^.*\/([a-f0-9]+)$/i, "$1");
  if (!/^[a-f0-9]{16,64}$/i.test(cleanId)) {
    throw new Error("Invalid Gist ID.");
  }
  const res = await fetchImpl(`https://api.github.com/gists/${encodeURIComponent(cleanId)}`, {
    method: "DELETE",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${String(token).trim()}`,
      "X-GitHub-Api-Version": "2022-11-28"
    }
  });
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`GitHub Gist delete error (${res.status}): ${errBody}`);
  }
  return { deleted: true, id: cleanId };
}
