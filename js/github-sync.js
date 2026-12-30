import { STORAGE_KEYS, loadJSON, saveJSON } from './storage.js';

export const DEFAULT_SYNC_CONFIG = {
  owner: 'branding93',
  repo: 'chor',
  branch: 'main',
  path: 'data/history.json',
  token: '',
  lastSyncAt: null,
  pendingSync: false,
  pendingHistorySync: false,
  pendingRepertoireSync: false
};

export function loadSyncConfig() {
  const saved = loadJSON(STORAGE_KEYS.githubSync, {});
  const pendingHistorySync = typeof saved.pendingHistorySync === 'boolean'
    ? saved.pendingHistorySync
    : Boolean(saved.pendingSync);
  const pendingRepertoireSync = Boolean(saved.pendingRepertoireSync);
  return {
    owner: typeof saved.owner === 'string' && saved.owner.trim() ? saved.owner.trim() : DEFAULT_SYNC_CONFIG.owner,
    repo: typeof saved.repo === 'string' && saved.repo.trim() ? saved.repo.trim() : DEFAULT_SYNC_CONFIG.repo,
    branch: typeof saved.branch === 'string' && saved.branch.trim() ? saved.branch.trim() : DEFAULT_SYNC_CONFIG.branch,
    path: typeof saved.path === 'string' && saved.path.trim() ? saved.path.trim() : DEFAULT_SYNC_CONFIG.path,
    token: typeof saved.token === 'string' ? saved.token.trim() : '',
    lastSyncAt: typeof saved.lastSyncAt === 'string' ? saved.lastSyncAt : null,
    pendingHistorySync,
    pendingRepertoireSync,
    pendingSync: pendingHistorySync || pendingRepertoireSync
  };
}

export function saveSyncConfig(config) {
  const pendingHistorySync = Boolean(config.pendingHistorySync);
  const pendingRepertoireSync = Boolean(config.pendingRepertoireSync);
  return saveJSON(STORAGE_KEYS.githubSync, {
    owner: config.owner || DEFAULT_SYNC_CONFIG.owner,
    repo: config.repo || DEFAULT_SYNC_CONFIG.repo,
    branch: config.branch || DEFAULT_SYNC_CONFIG.branch,
    path: config.path || DEFAULT_SYNC_CONFIG.path,
    token: config.token || '',
    lastSyncAt: config.lastSyncAt || null,
    pendingHistorySync,
    pendingRepertoireSync,
    pendingSync: pendingHistorySync || pendingRepertoireSync
  });
}

export function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUtf8(base64) {
  const cleaned = String(base64 || '').replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function buildContentsUrl(config, includeRef = false, filePath = config.path) {
  const base = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${filePath}`;
  return includeRef ? `${base}?ref=${encodeURIComponent(config.branch)}` : base;
}

function buildHeaders(token, withJsonBody = false) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (withJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function parseHistoryFile(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { history: {}, updatedAt: null };
  }
  const rawHistory = parsed.history && typeof parsed.history === 'object'
    ? parsed.history
    : {};
  return {
    history: rawHistory,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null
  };
}

/**
 * Fetches central history JSON.
 * Prefers GitHub Contents API (always up-to-date, zero GitHub Pages CDN lag)
 * and falls back to static ./data/history.json if offline or rate-limited.
 */
export async function fetchRemoteHistory(config) {
  const isLocalHost = typeof window !== 'undefined'
    && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const shouldTryApi = Boolean(config.token) || !isLocalHost;

  // 1. Try GitHub API first when online (instant freshness, especially with token)
  if (shouldTryApi) {
    try {
      const res = await fetch(buildContentsUrl(config, true), {
        method: 'GET',
        headers: buildHeaders(config.token),
        cache: 'no-store'
      });

      if (res.ok) {
        const meta = await res.json();
        if (meta && typeof meta.content === 'string') {
          const decoded = base64ToUtf8(meta.content);
          const parsed = JSON.parse(decoded);
          const { history, updatedAt } = parseHistoryFile(parsed);
          return {
            ok: true,
            history,
            updatedAt,
            sha: meta.sha || null,
            source: 'github-api'
          };
        }
      } else if (res.status === 401 || res.status === 403) {
        // If token is invalid, surface auth error only when token is set; otherwise fall back to static file
        if (config.token) {
          return {
            ok: false,
            authError: true,
            status: res.status,
            error: res.status === 401
              ? 'GitHub-Token ungültig oder abgelaufen.'
              : 'Fehlende Berechtigung für dieses Repository.'
          };
        }
      }
    } catch {
      // Network error or blocked host — fall through to static relative file
    }
  }

  // 2. Fallback: static relative ./data/history.json hosted on GitHub Pages / local server
  try {
    const res = await fetch(`./${config.path}`, { cache: 'no-cache' });
    if (res.ok) {
      const parsed = await res.json();
      const { history, updatedAt } = parseHistoryFile(parsed);
      return {
        ok: true,
        history,
        updatedAt,
        sha: null,
        source: 'static-file'
      };
    }
  } catch {
    // Offline fallback
  }

  return {
    ok: false,
    authError: false,
    error: 'Konnte zentrale Historie nicht laden (offline).'
  };
}

/**
 * Tests whether the configured token can read and write to the target repository.
 */
export async function testGitHubConnection(config) {
  if (!config.token) {
    return { ok: false, error: 'Bitte zuerst einen GitHub-Token eingeben.' };
  }

  try {
    const repoUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
    const repoRes = await fetch(repoUrl, {
      method: 'GET',
      headers: buildHeaders(config.token),
      cache: 'no-store'
    });

    if (repoRes.status === 401) {
      return { ok: false, error: 'Token ungültig oder abgelaufen (HTTP 401).' };
    }
    if (repoRes.status === 404) {
      return { ok: false, error: `Repository „${config.owner}/${config.repo}“ nicht gefunden oder kein Zugriff.` };
    }
    if (!repoRes.ok) {
      return { ok: false, error: `GitHub-Antwort: HTTP ${repoRes.status}.` };
    }

    const repoData = await repoRes.json();
    if (repoData.permissions && repoData.permissions.push === false) {
      return { ok: false, error: 'Token hat nur Leserechte – bitte „Contents: Read and write“ aktivieren.' };
    }

    return {
      ok: true,
      repoFullName: repoData.full_name || `${config.owner}/${config.repo}`
    };
  } catch {
    return { ok: false, error: 'Verbindung zu GitHub fehlgeschlagen (Netzwerk/Offline).' };
  }
}

/**
 * Commits the full history map to data/history.json via the GitHub Contents API.
 */
export async function pushRemoteHistory(config, historyMap, commitMessage = 'Update Metal Chor history') {
  if (!config.token) {
    return { ok: false, error: 'Kein GitHub-Token hinterlegt.' };
  }

  // Build deterministic, clean JSON payload sorted by date descending
  const sortedHistory = {};
  Object.keys(historyMap || {})
    .sort((a, b) => b.localeCompare(a))
    .forEach((dateKey) => {
      const entry = historyMap[dateKey];
      if (entry && Array.isArray(entry.songIds) && entry.songIds.length > 0) {
        sortedHistory[dateKey] = entry;
      }
    });

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      let currentSha = null;
      const getRes = await fetch(buildContentsUrl(config, true), {
        method: 'GET',
        headers: buildHeaders(config.token),
        cache: 'no-store'
      });

      if (getRes.ok) {
        const meta = await getRes.json();
        currentSha = meta && meta.sha ? meta.sha : null;
      } else if (getRes.status === 401) {
        return { ok: false, authError: true, error: 'GitHub-Token ungültig oder abgelaufen.' };
      } else if (getRes.status === 403) {
        return { ok: false, authError: true, error: 'Keine Schreibberechtigung (Contents: Read and write erforderlich).' };
      } else if (getRes.status !== 404) {
        return { ok: false, error: `Fehler beim Lesen vor dem Sync (HTTP ${getRes.status}).` };
      }

      const updatedAt = new Date().toISOString();
      const payload = {
        app: 'Metal Chor Historie',
        schemaVersion: 1,
        updatedAt,
        history: sortedHistory
      };

      const jsonString = `${JSON.stringify(payload, null, 2)}\n`;
      const body = {
        message: commitMessage,
        content: utf8ToBase64(jsonString),
        branch: config.branch
      };
      if (currentSha) {
        body.sha = currentSha;
      }

      const putRes = await fetch(buildContentsUrl(config, false), {
        method: 'PUT',
        headers: buildHeaders(config.token, true),
        body: JSON.stringify(body)
      });

      if (putRes.status === 409 && attempt === 0) {
        continue;
      }
      if (putRes.status === 401) {
        return { ok: false, authError: true, error: 'GitHub-Token ungültig oder abgelaufen.' };
      }
      if (putRes.status === 403) {
        return { ok: false, authError: true, error: 'Token darf nicht schreiben – „Contents: Read and write“ prüfen.' };
      }
      if (putRes.status === 409) {
        return { ok: false, conflict: true, error: 'Konflikt beim Speichern – bitte kurz erneut synchronisieren.' };
      }
      if (!putRes.ok) {
        return { ok: false, error: `Sync fehlgeschlagen (HTTP ${putRes.status}).` };
      }

      const putData = await putRes.json();
      return {
        ok: true,
        updatedAt,
        sha: putData && putData.content ? putData.content.sha : null
      };
    }

    return { ok: false, conflict: true, error: 'Konflikt beim Speichern – bitte kurz erneut synchronisieren.' };
  } catch {
    return { ok: false, error: 'Offline – lokal gespeichert. Später erneut synchronisieren.' };
  }
}

const REPERTOIRE_PATH = 'data/repertoire.json';

/**
 * Fetches central data/repertoire.json (including song status: aktiv | inaktiv | gelöscht).
 */
export async function fetchRemoteRepertoire(config) {
  const isLocalHost = typeof window !== 'undefined'
    && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const shouldTryApi = Boolean(config.token) || !isLocalHost;

  if (shouldTryApi) {
    try {
      const res = await fetch(buildContentsUrl(config, true, REPERTOIRE_PATH), {
        method: 'GET',
        headers: buildHeaders(config.token),
        cache: 'no-store'
      });

      if (res.ok) {
        const meta = await res.json();
        if (meta && typeof meta.content === 'string') {
          const decoded = base64ToUtf8(meta.content);
          const parsed = JSON.parse(decoded);
          if (Array.isArray(parsed)) {
            return { ok: true, repertoire: parsed, sha: meta.sha || null, source: 'github-api' };
          }
        }
      } else if ((res.status === 401 || res.status === 403) && config.token) {
        return {
          ok: false,
          authError: true,
          status: res.status,
          error: res.status === 401
            ? 'GitHub-Token ungültig oder abgelaufen.'
            : 'Fehlende Berechtigung für dieses Repository.'
        };
      }
    } catch {
      // Fall back to static ./data/repertoire.json
    }
  }

  try {
    const res = await fetch(`./${REPERTOIRE_PATH}`, { cache: 'no-cache' });
    if (res.ok) {
      const parsed = await res.json();
      if (Array.isArray(parsed)) {
        return { ok: true, repertoire: parsed, sha: null, source: 'static-file' };
      }
    }
  } catch {
    // Offline fallback
  }

  return { ok: false, error: 'Repertoire konnte nicht abgerufen werden.' };
}

/**
 * Commits updated data/repertoire.json (including song status changes) via GitHub Contents API.
 */
export async function pushRemoteRepertoire(config, repertoireList, commitMessage = 'Update Metal Chor repertoire status') {
  if (!config.token) {
    return { ok: false, error: 'Kein GitHub-Token hinterlegt.' };
  }

  const normalized = (Array.isArray(repertoireList) ? repertoireList : []).map((song) => ({
    nr: song.nr,
    id: song.id,
    title: song.title,
    artist: song.artist,
    status: song.status === 'inaktiv' || song.status === 'gelöscht' ? song.status : 'aktiv'
  }));

  const jsonString = `${JSON.stringify(normalized, null, 2)}\n`;
  const encodedContent = utf8ToBase64(jsonString);

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      let currentSha = null;
      const getRes = await fetch(buildContentsUrl(config, true, REPERTOIRE_PATH), {
        method: 'GET',
        headers: buildHeaders(config.token),
        cache: 'no-store'
      });

      if (getRes.ok) {
        const meta = await getRes.json();
        currentSha = meta && meta.sha ? meta.sha : null;
      } else if (getRes.status === 401) {
        return { ok: false, authError: true, error: 'GitHub-Token ungültig oder abgelaufen.' };
      } else if (getRes.status === 403) {
        return { ok: false, authError: true, error: 'Keine Schreibberechtigung (Contents: Read and write erforderlich).' };
      } else if (getRes.status !== 404) {
        return { ok: false, error: `Fehler beim Lesen von repertoire.json (HTTP ${getRes.status}).` };
      }

      const body = {
        message: commitMessage,
        content: encodedContent,
        branch: config.branch
      };
      if (currentSha) {
        body.sha = currentSha;
      }

      const putRes = await fetch(buildContentsUrl(config, false, REPERTOIRE_PATH), {
        method: 'PUT',
        headers: buildHeaders(config.token, true),
        body: JSON.stringify(body)
      });

      if (putRes.status === 409 && attempt === 0) {
        continue;
      }
      if (putRes.status === 401) {
        return { ok: false, authError: true, error: 'GitHub-Token ungültig oder abgelaufen.' };
      }
      if (putRes.status === 403) {
        return { ok: false, authError: true, error: 'Token darf nicht schreiben – „Contents: Read and write“ prüfen.' };
      }
      if (putRes.status === 409) {
        return { ok: false, conflict: true, error: 'Konflikt beim Speichern – bitte kurz erneut synchronisieren.' };
      }
      if (!putRes.ok) {
        return { ok: false, error: `Repertoire-Sync fehlgeschlagen (HTTP ${putRes.status}).` };
      }

      const putData = await putRes.json();
      return {
        ok: true,
        updatedAt: new Date().toISOString(),
        sha: putData && putData.content ? putData.content.sha : null
      };
    }

    return { ok: false, conflict: true, error: 'Konflikt beim Speichern – bitte kurz erneut synchronisieren.' };
  } catch {
    return { ok: false, error: 'Offline – Status lokal gespeichert. Später erneut synchronisieren.' };
  }
}

const NOTES_PATH = 'data/notes.json';

/**
 * Commits updated data/notes.json via GitHub Contents API (used when a newly added song includes an initial note).
 */
export async function pushRemoteNotes(config, notesPayload, commitMessage = 'Update Metal Chor notes') {
  if (!config.token) {
    return { ok: false, error: 'Kein GitHub-Token hinterlegt.' };
  }

  const jsonString = `${JSON.stringify(notesPayload, null, 2)}\n`;
  const encodedContent = utf8ToBase64(jsonString);

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      let currentSha = null;
      const getRes = await fetch(buildContentsUrl(config, true, NOTES_PATH), {
        method: 'GET',
        headers: buildHeaders(config.token),
        cache: 'no-store'
      });

      if (getRes.ok) {
        const meta = await getRes.json();
        currentSha = meta && meta.sha ? meta.sha : null;
      } else if (getRes.status === 401 || getRes.status === 403) {
        return { ok: false, authError: true, error: 'Keine Schreibberechtigung für data/notes.json.' };
      } else if (getRes.status !== 404) {
        return { ok: false, error: `Fehler beim Lesen von notes.json (HTTP ${getRes.status}).` };
      }

      const body = {
        message: commitMessage,
        content: encodedContent,
        branch: config.branch
      };
      if (currentSha) {
        body.sha = currentSha;
      }

      const putRes = await fetch(buildContentsUrl(config, false, NOTES_PATH), {
        method: 'PUT',
        headers: buildHeaders(config.token, true),
        body: JSON.stringify(body)
      });

      if (putRes.status === 409 && attempt === 0) {
        continue;
      }
      if (!putRes.ok) {
        return { ok: false, error: `Notizen-Sync fehlgeschlagen (HTTP ${putRes.status}).` };
      }

      return { ok: true, updatedAt: new Date().toISOString() };
    }

    return { ok: false, conflict: true, error: 'Konflikt beim Speichern der Notizen.' };
  } catch {
    return { ok: false, error: 'Offline – Notiz lokal gespeichert.' };
  }
}
