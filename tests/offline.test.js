import { describe, it, expect } from "vitest";
import { offlineReply } from "../src/lib/offlineModel";
import { buildContextPrompt } from "../src/lib/rag";

describe("offline demo model", () => {
  it("answers from retrieved excerpts with citations", () => {
    const context = buildContextPrompt([
      { docName: "a.md", text: "The office opens at 9:00. The Kolkata office closes earlier, at 19:00." },
      { docName: "b.md", text: "Error E-317 means fewer than eight satellites are locked." },
    ]);
    const reply = offlineReply([
      { role: "system", content: "be helpful" },
      { role: "system", content: context },
      { role: "user", content: "When does the Kolkata office close?" },
    ]);
    expect(reply).toContain("closes earlier, at 19:00. [1]");
    expect(reply).not.toContain("E-317");
  });

  it("falls back to help text without documents", () => {
    expect(offlineReply([{ role: "user", content: "hello" }])).toContain("Samples");
  });
});
