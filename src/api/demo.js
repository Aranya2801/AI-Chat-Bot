// Static demo build (GitHub Pages). There is no Node server there, so the
// /api routes don't exist. Two ways to chat instead:
//
// 1. "demo-offline": a small local responder (src/lib/offlineModel.js) that
//    answers from retrieved document excerpts. Needs no key, so anyone opening
//    the link can try document Q&A straight away.
// 2. Bring your own key: the visitor pastes an OpenAI-compatible base URL and
//    key in Settings. Requests then go from the browser to that provider. The
//    key is kept in this browser's localStorage and nowhere else.
//
// The normal build (npm run build) has VITE_DEMO unset and none of this runs.

export const IS_DEMO = import.meta.env.VITE_DEMO === "true";
export const OFFLINE_MODEL = "demo-offline";

const KEY = "aichat:byok";

export function loadByok() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { baseUrl: saved.baseUrl || "https://api.openai.com/v1", apiKey: saved.apiKey || "" };
  } catch {
    return { baseUrl: "https://api.openai.com/v1", apiKey: "" };
  }
}

export function saveByok({ baseUrl, apiKey }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ baseUrl: baseUrl.trim().replace(/\/$/, ""), apiKey: apiKey.trim() }));
  } catch {
    /* private mode, quota: the key just won't survive a reload */
  }
}

export function providerHeaders(apiKey) {
  const h = { "Content-Type": "application/json" };
  if (apiKey) h.Authorization = `Bearer ${apiKey}`;
  return h;
}
