// ============================================================
// OllamaChat — storage.js
// Wraps localStorage access: conversation history, selected
// model, and lightweight preferences. Fails gracefully if
// storage is unavailable (private browsing, quota, etc).
// ============================================================

import { STORAGE_KEYS } from "./constants.js";

function safeGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn(`[storage] failed to read "${key}"`, err);
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`[storage] failed to write "${key}"`, err);
    return false;
  }
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn(`[storage] failed to remove "${key}"`, err);
  }
}

export const storage = {
  loadConversation() {
    return safeGet(STORAGE_KEYS.CONVERSATION) || [];
  },
  saveConversation(messages) {
    return safeSet(STORAGE_KEYS.CONVERSATION, messages);
  },
  clearConversation() {
    safeRemove(STORAGE_KEYS.CONVERSATION);
  },

  loadSelectedModel() {
    return safeGet(STORAGE_KEYS.SELECTED_MODEL);
  },
  saveSelectedModel(modelName) {
    return safeSet(STORAGE_KEYS.SELECTED_MODEL, modelName);
  },

  loadPreferences() {
    return safeGet(STORAGE_KEYS.PREFERENCES) || { sidebarCollapsed: false };
  },
  savePreferences(prefs) {
    return safeSet(STORAGE_KEYS.PREFERENCES, prefs);
  },
};
