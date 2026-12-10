// Client side of the API. Everything goes through our own /api routes (see
// server/index.js), so no key ever reaches the browser.

import { createSSEParser } from "../lib/sse";
import { IS_DEMO, OFFLINE_MODEL, loadByok, providerHeaders } from "./demo";
import { streamOffline } from "../lib/offlineModel";

// In the static demo the browser talks to the provider itself (see demo.js).
function chatRequest(body, signal) {
  if (!IS_DEMO) {
    return fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  }
  const { baseUrl, apiKey } = loadByok();
  return fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: providerHeaders(apiKey),
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  });
}

/**
 * Stream a chat completion.
 *
 * onToken(fullTextSoFar) fires on every delta. Resolves with
 * { content, stats: { ttftMs, totalMs, chars } } when the stream ends.
 * Pass an AbortSignal to support the stop button.
 */
export async function streamChat({ model, messages, temperature, maxTokens, signal }, onToken) {
  if (IS_DEMO && model === OFFLINE_MODEL) return streamOffline(messages, onToken, signal);
  if (IS_DEMO && !loadByok().apiKey && !/localhost|127\.0\.0\.1/.test(loadByok().baseUrl)) {
    throw new Error(`To use "${model}", add an API key in Settings, or switch the model to ${OFFLINE_MODEL}.`);
  }

  const started = performance.now();
  let firstTokenAt = null;

  const res = await chatRequest({ model, messages, temperature, max_tokens: maxTokens }, signal);

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const message = typeof err.error === "string" ? err.error : err.error?.message;
    throw new Error(message || `Request failed (${res.status})`);
  }

  let content = "";
  let finished = false;
  const parser = createSSEParser((evt) => {
    if (evt.done) {
      finished = true;
      return;
    }
    const delta = evt.json?.choices?.[0]?.delta?.content;
    if (delta) {
      if (firstTokenAt === null) firstTokenAt = performance.now();
      content += delta;
      onToken(content);
    }
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  try {
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.flush();
  } finally {
    // after [DONE] there may still be bytes in flight; we don't need them
    if (finished) reader.cancel().catch(() => {});
  }

  const end = performance.now();
  return {
    content,
    stats: {
      ttftMs: firstTokenAt ? Math.round(firstTokenAt - started) : null,
      totalMs: Math.round(end - started),
      chars: content.length,
    },
  };
}

export async function embed(texts) {
  if (IS_DEMO) return embedDirect(texts);
  const res = await fetch("/api/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: texts }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Embedding failed");
  return data.vectors;
}

// embeds in batches so a long PDF-turned-text doesn't hit the request limit
export async function embedMany(texts, batchSize = 64) {
  const out = [];
  for (let i = 0; i < texts.length; i += batchSize) {
    out.push(...(await embed(texts.slice(i, i + batchSize))));
  }
  return out;
}

async function embedDirect(texts) {
  const { baseUrl, apiKey } = loadByok();
  if (!apiKey && !/localhost|127\.0\.0\.1/.test(baseUrl)) throw new Error("no API key set");
  const res = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: providerHeaders(apiKey),
    body: JSON.stringify({ model: "text-embedding-3-small", input: texts }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || "Embedding failed");
  return data.data.map((d) => d.embedding);
}

export async function fetchModels() {
  if (IS_DEMO) return [OFFLINE_MODEL, "gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "llama-3.1-8b-instant", "llama3.1"];
  try {
    const res = await fetch("/api/models");
    const { models } = await res.json();
    return models?.length ? models : null;
  } catch {
    return null;
  }
}
