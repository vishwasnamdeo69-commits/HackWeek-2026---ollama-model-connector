// ============================================================
// OllamaChat — chat.js
// Orchestrates the conversation lifecycle: composing a user
// turn, streaming the assistant reply, regeneration, and
// clearing history. Talks to api.js for network work and to
// renderer.js for DOM updates.
// ============================================================

import { streamChat, OllamaError } from "./api.js";
import { store } from "./state.js";
import { storage } from "./storage.js";
import { uid } from "./utils.js";
import {
  renderMessage,
  updateMessageContent,
  removeMessageDOM,
  clearConversationDOM,
  showEmptyState,
  scrollToBottomForce,
  setSendButtonState,
  showToast,
} from "./renderer.js";
import { ROLE, CONNECTION_STATUS } from "./constants.js";
import { renderConnectionStatus } from "./renderer.js";

let activeAbortController = null;

/** Rehydrate conversation from localStorage into state + DOM on boot. */
export function restoreConversation() {
  const saved = storage.loadConversation();
  store.set({ messages: saved });
  if (!saved.length) {
    showEmptyState(true);
    return;
  }
  showEmptyState(false);
  clearConversationDOM();
  saved.forEach((m) => renderMessage(m, { animate: false }));
  scrollToBottomForce();
}

function persist() {
  storage.saveConversation(store.get("messages"));
}

function toOllamaMessages(messages) {
  return messages.filter((m) => !m.isStreaming).map((m) => ({ role: m.role, content: m.content }));
}

/** Add a user message and kick off the assistant's streaming reply. */
export async function sendUserMessage(text) {
  const trimmed = text.trim();
  if (!trimmed || store.get("isGenerating")) return;

  const model = store.get("selectedModel");
  if (!model) {
    showToast("Select a model before sending a message.", { icon: "check" });
    return;
  }

  showEmptyState(false);

  const userMessage = {
    id: uid("msg"),
    role: ROLE.USER,
    content: trimmed,
    timestamp: Date.now(),
  };

  const messages = [...store.get("messages"), userMessage];
  store.set({ messages });
  renderMessage(userMessage);
  persist();

  await runAssistantTurn();
}

/** Run (or re-run) the assistant's reply to the current message history. */
async function runAssistantTurn() {
  const model = store.get("selectedModel");
  const assistantMessage = {
    id: uid("msg"),
    role: ROLE.ASSISTANT,
    content: "",
    timestamp: Date.now(),
    isStreaming: true,
  };

  let messages = [...store.get("messages"), assistantMessage];
  store.set({ messages, isGenerating: true });
  renderMessage(assistantMessage);
  setSendButtonState({ generating: true });

  activeAbortController = new AbortController();

  try {
    const history = toOllamaMessages(store.get("messages").filter((m) => m.id !== assistantMessage.id));

    await streamChat({
      model,
      messages: history,
      signal: activeAbortController.signal,
      onToken: (token) => {
        assistantMessage.content += token;
        updateMessageContent(assistantMessage);
      },
    });

    assistantMessage.isStreaming = false;
    updateMessageContent(assistantMessage);
  } catch (err) {
    assistantMessage.isStreaming = false;

    if (err?.name === "AbortError") {
      assistantMessage.content = assistantMessage.content || "_Generation stopped._";
      updateMessageContent(assistantMessage);
    } else {
      const isOllamaError = err instanceof OllamaError;
      const friendly = isOllamaError
        ? err.message
        : "Something went wrong while generating a response.";
      assistantMessage.content =
        assistantMessage.content || `⚠️ ${friendly}`;
      updateMessageContent(assistantMessage);

      if (isOllamaError && (err.kind === "offline" || err.kind === "timeout")) {
        store.set({ connection: CONNECTION_STATUS.OFFLINE });
        renderConnectionStatus(CONNECTION_STATUS.OFFLINE);
      }
      showToast("The response couldn't be completed.", { icon: "check" });
    }
  } finally {
    activeAbortController = null;
    store.set({ isGenerating: false, messages: [...store.get("messages")] });
    setSendButtonState({ generating: false });
    persist();
  }
}

/** Stop an in-flight generation. */
export function stopGenerating() {
  activeAbortController?.abort();
}

/** Regenerate the assistant's reply for a given message id, replacing it in place. */
export async function regenerateMessage(messageId) {
  if (store.get("isGenerating")) return;
  const messages = store.get("messages");
  const idx = messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return;

  // Drop the target assistant message and anything after it.
  const trimmedHistory = messages.slice(0, idx);
  trimmedHistory.forEach((m) => {}); // no-op, keeps intent explicit
  messages.slice(idx).forEach((m) => removeMessageDOM(m.id));

  store.set({ messages: trimmedHistory });
  persist();

  await runAssistantTurn();
}

/** Fully clear the conversation, keeping the selected model. */
export function clearConversation() {
  store.set({ messages: [] });
  storage.clearConversation();
  clearConversationDOM();
  showEmptyState(true);
  showToast("Conversation cleared.");
}

export function getMessageById(id) {
  return store.get("messages").find((m) => m.id === id);
}
