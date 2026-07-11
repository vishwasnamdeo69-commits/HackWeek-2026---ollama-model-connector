// ============================================================
// OllamaChat — models.js
// Handles discovering installed Ollama models and switching
// between them (which starts a fresh conversation context).
// ============================================================

import { fetchInstalledModels, OllamaError } from "./api.js";
import { store } from "./state.js";
import { storage } from "./storage.js";
import { renderModelOptions, renderConnectionStatus, renderConnectionErrorCard, showEmptyState } from "./renderer.js";
import { CONNECTION_STATUS } from "./constants.js";

/**
 * Load models from Ollama and update state + UI.
 * Returns true on success, false if Ollama is unreachable.
 */
export async function refreshModels({ silent = false } = {}) {
  if (!silent) {
    store.set({ connection: CONNECTION_STATUS.CONNECTING });
    renderConnectionStatus(CONNECTION_STATUS.CONNECTING);
  }

  try {
    const models = await fetchInstalledModels();
    const savedModel = storage.loadSelectedModel();
    const selected =
      (savedModel && models.some((m) => m.name === savedModel) && savedModel) || models[0]?.name || null;

    store.set({ models, selectedModel: selected, connection: CONNECTION_STATUS.CONNECTED });
    renderConnectionStatus(CONNECTION_STATUS.CONNECTED);
    renderModelOptions(models, selected);

    if (!models.length) {
      showEmptyState(false);
      renderConnectionErrorCard({
        title: "No models installed",
        message: "Pull a model to get started, e.g. <code>ollama pull llama3</code>, then retry.",
      });
    }

    return true;
  } catch (err) {
    const isOllamaError = err instanceof OllamaError;
    const status = isOllamaError && err.kind === "timeout" ? CONNECTION_STATUS.ERROR : CONNECTION_STATUS.OFFLINE;
    store.set({ connection: status, models: [] });
    renderConnectionStatus(status);
    renderModelOptions([], null);

    showEmptyState(false);
    renderConnectionErrorCard({
      title: "Ollama isn't running",
      message:
        "OllamaChat couldn't reach <code>http://localhost:11434</code>. Start the server with <code>ollama serve</code>, then retry.",
    });

    return false;
  }
}

/** Switch the active model, persisting the choice. */
export function selectModel(name) {
  store.set({ selectedModel: name });
  storage.saveSelectedModel(name);
}
