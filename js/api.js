// ============================================================
// OllamaChat — api.js
// All communication with the local Ollama server lives here.
// Two responsibilities: listing installed models, and running
// a streaming /api/chat request.
// ============================================================

import { ENDPOINTS, REQUEST_TIMEOUT_MS } from "./constants.js";

/** Thrown for any Ollama-related failure, carrying a `kind` for the UI to branch on. */
export class OllamaError extends Error {
  constructor(message, kind = "unknown") {
    super(message);
    this.name = "OllamaError";
    this.kind = kind; // "offline" | "timeout" | "http" | "parse" | "unknown"
  }
}

function withTimeout(signal, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  if (signal) {
    signal.addEventListener("abort", () => controller.abort());
  }
  return { controller, cancel: () => clearTimeout(timer) };
}

/**
 * Fetch the list of installed models from GET /api/tags.
 * Returns an array of { name, size, modifiedAt }.
 */
export async function fetchInstalledModels() {
  const { controller, cancel } = withTimeout(null, REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINTS.TAGS, { signal: controller.signal });
    cancel();
    if (!res.ok) {
      throw new OllamaError(`Ollama responded with HTTP ${res.status}`, "http");
    }
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];
    return models
      .map((m) => ({
        name: m.name || m.model,
        size: m.size,
        modifiedAt: m.modified_at,
        family: m.details?.family,
        paramSize: m.details?.parameter_size,
      }))
      .filter((m) => Boolean(m.name));
  } catch (err) {
    cancel();
    if (err.name === "AbortError") {
      throw new OllamaError("Timed out while reaching Ollama.", "timeout");
    }
    if (err instanceof OllamaError) throw err;
    throw new OllamaError("Could not reach Ollama at http://localhost:11434.", "offline");
  }
}

/**
 * Stream a chat completion from POST /api/chat.
 *
 * @param {Object} params
 * @param {string} params.model
 * @param {{role: string, content: string}[]} params.messages
 * @param {(token: string) => void} params.onToken - called for each incoming text chunk
 * @param {AbortSignal} [params.signal] - external abort signal (e.g. a "stop" button)
 * @returns {Promise<string>} the full assembled response text
 */
export async function streamChat({ model, messages, onToken, signal }) {
  let res;
  try {
    res = await fetch(ENDPOINTS.CHAT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
      }),
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new OllamaError("Could not reach Ollama at http://localhost:11434.", "offline");
  }

  if (!res.ok || !res.body) {
    throw new OllamaError(`Ollama responded with HTTP ${res.status}`, "http");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        full += consumeLine(trimmed, onToken);
      }
    }
    // Flush any trailing buffered line.
    if (buffer.trim()) {
      full += consumeLine(buffer.trim(), onToken);
    }
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new OllamaError("Streaming connection was interrupted.", "unknown");
  }

  return full;
}

function consumeLine(line, onToken) {
  try {
    const json = JSON.parse(line);
    const chunk = json?.message?.content ?? "";
    if (chunk) onToken(chunk);
    return chunk;
  } catch {
    // Non-JSON keep-alive line or partial payload — ignore silently.
    return "";
  }
}

/** Lightweight reachability probe used for the connection indicator. */
export async function pingOllama() {
  try {
    await fetchInstalledModels();
    return true;
  } catch {
    return false;
  }
}
