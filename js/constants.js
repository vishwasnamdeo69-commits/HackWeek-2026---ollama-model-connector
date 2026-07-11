// ============================================================
// OllamaChat — constants.js
// Central configuration values used across modules.
// ============================================================

export const OLLAMA_BASE_URL = "http://localhost:11434";

export const ENDPOINTS = {
  TAGS: `${OLLAMA_BASE_URL}/api/tags`,
  CHAT: `${OLLAMA_BASE_URL}/api/chat`,
};

export const STORAGE_KEYS = {
  CONVERSATION: "ollamachat.conversation.v1",
  SELECTED_MODEL: "ollamachat.selectedModel.v1",
  PREFERENCES: "ollamachat.preferences.v1",
};

export const CONNECTION_STATUS = {
  CONNECTED: "connected",
  CONNECTING: "connecting",
  OFFLINE: "offline",
  ERROR: "error",
};

export const CONNECTION_LABELS = {
  [CONNECTION_STATUS.CONNECTED]: "Connected",
  [CONNECTION_STATUS.CONNECTING]: "Connecting…",
  [CONNECTION_STATUS.OFFLINE]: "Ollama offline",
  [CONNECTION_STATUS.ERROR]: "Connection error",
};

export const ROLE = {
  USER: "user",
  ASSISTANT: "assistant",
};

export const POLL_INTERVAL_MS = 15000;
export const REQUEST_TIMEOUT_MS = 30000;

export const EXPORT_FORMATS = ["markdown", "txt", "json"];

export const SUGGESTED_PROMPTS = [
  "Explain how transformers process attention",
  "Write a Python function to reverse a linked list",
  "Draft a README outline for my project",
  "What's the difference between let, const and var?",
];
