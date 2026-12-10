import { useChat } from "../context/ChatContext";
import { IS_DEMO, OFFLINE_MODEL } from "../api/demo";

const docPrompts = [
  "How many vacation days can roll over into next year?",
  "What does error E-317 mean on the drone?",
  "When does the Kolkata office close?",
  "Explain the difference between precision and recall with an example",
];

const prompts = [
  "Explain the difference between precision and recall with an example",
  "Write a Python function that removes duplicates but keeps order",
  "Summarise the documents I uploaded in five bullet points",
  "What are the trade-offs of RAG vs fine-tuning?",
];

export default function WelcomeScreen() {
  const { sendMessage, settings, documents } = useChat();
  const hasDocs = documents.some((d) => d.status === "ready");
  const shown = IS_DEMO && settings.model === OFFLINE_MODEL && hasDocs ? docPrompts : prompts;

  return (
    <div className="welcome-screen">
      <h1 className="welcome-title">What do you want to work on?</h1>
      <p className="welcome-subtitle">
        Using <code>{settings.model}</code>.{" "}
        {hasDocs
          ? "Your uploaded documents will be searched for every question."
          : "Upload .txt / .md files in the sidebar to ask questions about them."}
      </p>
      {IS_DEMO && (
        <p className="demo-note">
          Live demo with no backend. Three sample documents are loaded (see the sidebar), and{" "}
          <code>{OFFLINE_MODEL}</code> answers questions about them with no key. For full chat, add your own
          API key in Settings.
        </p>
      )}
      <div className="prompt-grid">
        {shown.map((p) => (
          <button key={p} className="prompt-card" onClick={() => sendMessage(p)}>
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}
