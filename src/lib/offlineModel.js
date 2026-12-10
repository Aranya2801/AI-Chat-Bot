// The "demo-offline" model used by the static demo. It is not a language
// model. With documents loaded it picks the sentences from the retrieved
// excerpts that share the most terms with the question and returns them with
// their [n] citations, so retrieval can be tried with no API key. Without
// documents it has a few canned replies and otherwise explains what it can do.

import { tokenize } from "./bm25";

const NOTE =
  "\n\n_Offline demo model: these sentences are copied from the retrieved excerpts, not written by an LLM. Add an API key in Settings to get generated answers._";

const CANNED = [
  {
    match: /precision.*recall|recall.*precision/i,
    text: `**Precision** is the share of the items you flagged that were actually positive. **Recall** is the share of the actual positives that you managed to flag.

Example: a spam filter marks 10 emails as spam. 8 really are spam, and there were 20 spam emails in total.

- Precision = 8 / 10 = **0.80**
- Recall = 8 / 20 = **0.40**

Raising the threshold usually increases precision and lowers recall. Which one matters more depends on the cost of each mistake: a missed tumour is worse than a false alarm, a spam filter that hides real mail is worse than one that lets some spam through.`,
  },
  {
    match: /duplicate/i,
    text: `\`\`\`python
def dedupe(items):
    seen = set()
    out = []
    for x in items:
        if x not in seen:
            seen.add(x)
            out.append(x)
    return out
\`\`\`

For hashable items there is also a one-liner, since dicts keep insertion order from Python 3.7:

\`\`\`python
list(dict.fromkeys(items))
\`\`\``,
  },
  {
    match: /rag.*fine.?tun|fine.?tun.*rag/i,
    text: `| | RAG | Fine-tuning |
|---|---|---|
| Adds new facts | Yes, just add documents | Poorly, and they go stale |
| Changes style or format | A little, through the prompt | Yes, this is what it is good at |
| Can cite sources | Yes | No |
| Cost to update | Re-index the documents | Train again |
| Extra latency | Retrieval step per question | None |

A common split: use RAG for knowledge that changes, and fine-tune only when you need a behaviour the prompt can't get reliably.`,
  },
];

const HELP = `This is the offline demo model, so it can't hold an open conversation. Two things work without any setup:

1. **Document Q&A.** Three short sample documents are loaded in the Documents panel (bottom left). With them on, ask something like *"How many vacation days can roll over?"* or *"What does error E-317 mean?"*. The answer cites the excerpts it used, and you can expand them under the reply.
2. **The suggested prompts** on the start screen.

For normal chat, open **Settings** and paste an OpenAI-compatible base URL and API key (OpenAI, Groq, OpenRouter, or a local Ollama). The key stays in this browser.`;

function splitSentences(text) {
  return text
    .replace(/^#+\s*/gm, "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*]\s+/, "").trim())
    .filter((s) => s.length > 20);
}

// parses the block that buildContextPrompt() in rag.js writes
function parseExcerpts(context) {
  const out = [];
  const re = /\[(\d+)\] \(from "([^"]*)"\)\n([\s\S]*?)(?=\n\n---\n\n|$)/g;
  let m;
  while ((m = re.exec(context))) out.push({ n: Number(m[1]), doc: m[2], text: m[3] });
  return out;
}

export function offlineReply(messages) {
  const question = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const context = messages.find((m) => m.role === "system" && m.content.includes('(from "'));

  // general questions with a canned answer win over loosely matching excerpts,
  // otherwise "precision and recall ... example" pulls sentences that only share "example"
  const canned = CANNED.find((c) => c.match.test(question));
  if (canned) return canned.text;

  if (context) {
    const qTerms = new Set(tokenize(question));
    // overlapping chunks repeat sentences, so keep the first (best ranked) copy
    const seen = new Set();
    const candidates = [];
    for (const ex of parseExcerpts(context.content)) {
      for (const s of splitSentences(ex.text)) {
        if (seen.has(s)) continue;
        seen.add(s);
        candidates.push({ s, n: ex.n, terms: new Set(tokenize(s)) });
      }
    }
    // weight each question term by how rare it is among the candidate sentences,
    // so "317" in "E-317" counts for more than "error" or "e"
    const idf = (t) => {
      const df = candidates.filter((c) => c.terms.has(t)).length;
      return df ? Math.log(1 + candidates.length / df) : 0;
    };
    const weights = new Map([...qTerms].map((t) => [t, idf(t)]));
    const scored = [];
    for (const c of candidates) {
      let score = 0;
      for (const [t, w] of weights) if (c.terms.has(t)) score += w;
      // small bonus for earlier excerpts, which retrieval ranked higher
      if (score) scored.push({ s: c.s, n: c.n, score: score + 0.1 / c.n });
    }
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0]?.score ?? 0;
    const picked = scored.filter((p) => p.score >= best * 0.7).slice(0, 3);
    if (!picked.length) {
      return "The retrieved excerpts don't seem to cover this question. Try other words, or check the sources under this reply." + NOTE;
    }
    return "From your documents:\n\n" + picked.map((p) => `- ${p.s} [${p.n}]`).join("\n") + NOTE;
  }

  return HELP;
}

/**
 * Streams the reply word by word so the UI behaves the same as with a real
 * provider (stop button, time to first token, tokens/sec).
 */
export async function streamOffline(messages, onToken, signal) {
  const started = performance.now();
  const words = offlineReply(messages).split(/(\s+)/);
  let content = "";
  let firstTokenAt = null;
  for (const w of words) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    await new Promise((r) => setTimeout(r, w.trim() ? 18 : 0));
    content += w;
    if (firstTokenAt === null) firstTokenAt = performance.now();
    onToken(content);
  }
  return {
    content,
    stats: {
      ttftMs: Math.round(firstTokenAt - started),
      totalMs: Math.round(performance.now() - started),
      chars: content.length,
    },
  };
}
