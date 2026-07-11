// ============================================================
// OllamaChat — exporter.js
// Serializes the current conversation into downloadable files.
// ============================================================

import { downloadTextFile, formatFullTimestamp } from "./utils.js";

function dateStamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

export function exportConversation(messages, format, modelName) {
  if (!messages.length) return false;

  const stamp = dateStamp();

  if (format === "json") {
    const payload = {
      model: modelName,
      exportedAt: new Date().toISOString(),
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: formatFullTimestamp(m.timestamp),
      })),
    };
    downloadTextFile(`ollamachat-${stamp}.json`, JSON.stringify(payload, null, 2), "application/json");
    return true;
  }

  if (format === "markdown") {
    const lines = [`# OllamaChat Conversation`, ``, `Model: \`${modelName || "unknown"}\``, ``, `---`, ``];
    messages.forEach((m) => {
      const who = m.role === "user" ? "**You**" : "**Assistant**";
      lines.push(`${who} · _${formatFullTimestamp(m.timestamp)}_`, "", m.content, "", "---", "");
    });
    downloadTextFile(`ollamachat-${stamp}.md`, lines.join("\n"), "text/markdown");
    return true;
  }

  // Plain text
  const lines = [`OllamaChat Conversation`, `Model: ${modelName || "unknown"}`, ""];
  messages.forEach((m) => {
    const who = m.role === "user" ? "You" : "Assistant";
    lines.push(`[${formatFullTimestamp(m.timestamp)}] ${who}:`, m.content, "");
  });
  downloadTextFile(`ollamachat-${stamp}.txt`, lines.join("\n"), "text/plain");
  return true;
}
