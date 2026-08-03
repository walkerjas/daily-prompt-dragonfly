// Minimal API client. Session id is persisted per browser.
const SESSION_KEY = "dpp_session_id";
export function getSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

async function req(method, url, body) {
  const headers = { "x-session-id": getSessionId() };
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  const res = await fetch(url, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => req("GET", "/api/health"),
  questions: () => req("GET", "/api/questions"),
  createQuestion: (text, category) => req("POST", "/api/questions", { text, category }),
  live: () => req("GET", "/api/questions/live"),
  deleteQuestion: (id) => req("DELETE", `/api/questions/${id}`),
  setLive: (id) => req("PUT", `/api/questions/${id}/live`),
  setLiveOff: (id) => req("PUT", `/api/questions/${id}/live/off`),
  setSlot: (id, slot) => req("PUT", `/api/questions/${id}/slot/${slot}`),
  responses: () => req("GET", "/api/responses"),
  responsesFor: (qid) => req("GET", `/api/questions/${qid}/responses`),
  createResponse: (qid, body) => req("POST", `/api/questions/${qid}/responses`, body),
  deleteResponse: (id) => req("DELETE", `/api/responses/${id}`),
  react: (id, sessionId) => req("POST", `/api/responses/${id}/react`, { sessionId }),
  shouts: (id) => req("GET", `/api/responses/${id}/shouts`),
  shout: (id, body) => req("POST", `/api/responses/${id}/shouts`, body),
  search: (q, type = "all") => req("GET", `/api/search?q=${encodeURIComponent(q)}&type=${type}`),
  metadata: (externalId) => req("GET", `/api/metadata/${encodeURIComponent(externalId)}`),
  watch: (externalId) => req("GET", `/api/watch/${encodeURIComponent(externalId)}`),
  stats: () => req("GET", "/api/stats"),
  upload: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return req("POST", "/api/upload", fd);
  },
  adminVerify: (password) => req("POST", "/api/admin/verify", { password }),
  bracket: {
    settings: () => req("GET", "/api/bracket/settings"),
    setSettings: (visible) => req("PUT", "/api/bracket/settings", { visible }),
    active: (sessionId) => req("GET", `/api/bracket/active?sessionId=${sessionId || ""}`),
    create: (name, capacity) => req("POST", "/api/bracket", { name, capacity }),
    setCapacity: (id, capacity) => req("PATCH", `/api/bracket/${id}/capacity`, { capacity }),
    setName: (id, name) => req("PATCH", `/api/bracket/${id}/name`, { name }),
    remove: (id) => req("DELETE", `/api/bracket/${id}`),
    addEntry: (id, entry) => req("POST", `/api/bracket/${id}/entries`, entry),
    removeEntry: (id, entryId) => req("DELETE", `/api/bracket/${id}/entries/${entryId}`),
    start: (id) => req("POST", `/api/bracket/${id}/start`),
    reset: (id) => req("POST", `/api/bracket/${id}/reset`),
    vote: (matchupId, sessionId, entryId) => req("POST", `/api/bracket/matchups/${matchupId}/vote`, { sessionId, entryId }),
    closeRound: (id) => req("POST", `/api/bracket/${id}/round/close`),
  },
};
