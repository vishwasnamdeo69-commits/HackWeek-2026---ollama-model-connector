// ============================================================
// OllamaChat — app.js
// Bootstraps the application: wires up DOM event listeners and
// coordinates the other modules. Kept free of business logic —
// that lives in chat.js / models.js / exporter.js.
// ============================================================

import { store } from "./state.js";
import { storage } from "./storage.js";
import { refreshModels, selectModel } from "./models.js";
import {
  restoreConversation,
  sendUserMessage,
  stopGenerating,
  regenerateMessage,
  clearConversation,
  getMessageById,
} from "./chat.js";
import { exportConversation } from "./exporter.js";
import { copyToClipboard, autoGrowTextarea, debounce } from "./utils.js";
import { setModalOpen, showToast } from "./renderer.js";
import { SUGGESTED_PROMPTS } from "./constants.js";
import { POLL_INTERVAL_MS } from "./constants.js";

const els = {
  appShell: document.getElementById("appShell"),
  sidebarToggle: document.getElementById("sidebarToggle"),
  sidebarCollapseBtn: document.getElementById("sidebarCollapseBtn"),
  sidebarScrim: document.getElementById("sidebarScrim"),
  modelSelect: document.getElementById("modelSelect"),
  composerForm: document.getElementById("composerForm"),
  composerTextarea: document.getElementById("composerTextarea"),
  sendBtn: document.getElementById("sendBtn"),
  clearChatBtn: document.getElementById("clearChatBtn"),
  clearChatBtnNav: document.getElementById("clearChatBtnNav"),
  clearModal: document.getElementById("clearModal"),
  clearModalConfirm: document.getElementById("clearModalConfirm"),
  clearModalCancel: document.getElementById("clearModalCancel"),
  modelSwitchModal: document.getElementById("modelSwitchModal"),
  modelSwitchConfirm: document.getElementById("modelSwitchConfirm"),
  modelSwitchCancel: document.getElementById("modelSwitchCancel"),
  exportDropdownBtn: document.getElementById("exportDropdownBtn"),
  exportDropdownMenu: document.getElementById("exportDropdownMenu"),
  conversationInner: document.getElementById("conversationInner"),
  emptySuggestions: document.getElementById("emptySuggestions"),
  retryHost: document.getElementById("conversationInner"),
};

let pendingModelSwitch = null;

function init() {
  populateSuggestions();
  wireSidebar();
  wireComposer();
  wireModelSelect();
  wireClearChat();
  wireExportMenu();
  wireMessageActions();
  wireRetryDelegate();
  restoreConversation();
  bootConnection();
  window.addEventListener("resize", debounce(syncMobileState, 150));
}

function populateSuggestions() {
  if (!els.emptySuggestions) return;
  els.emptySuggestions.innerHTML = SUGGESTED_PROMPTS.map(
    (p) => `<button type="button" class="suggestion-chip" data-suggestion>${p}</button>`
  ).join("");
  els.emptySuggestions.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-suggestion]");
    if (!btn) return;
    els.composerTextarea.value = btn.textContent;
    els.composerTextarea.focus();
    autoGrowTextarea(els.composerTextarea);
  });
}

async function bootConnection() {
  const prefs = storage.loadPreferences();
  if (prefs.sidebarCollapsed) {
    els.appShell.classList.add("sidebar-collapsed");
    store.set({ sidebarCollapsed: true });
  }
  await refreshModels();
  setInterval(() => {
    if (!store.get("isGenerating")) refreshModels({ silent: true });
  }, POLL_INTERVAL_MS);
}

function wireSidebar() {
  els.sidebarToggle?.addEventListener("click", () => {
    els.appShell.classList.toggle("sidebar-open");
  });
  els.sidebarScrim?.addEventListener("click", () => {
    els.appShell.classList.remove("sidebar-open");
  });
  els.sidebarCollapseBtn?.addEventListener("click", () => {
    const collapsed = els.appShell.classList.toggle("sidebar-collapsed");
    store.set({ sidebarCollapsed: collapsed });
    const prefs = storage.loadPreferences();
    storage.savePreferences({ ...prefs, sidebarCollapsed: collapsed });
  });
}

function syncMobileState() {
  if (window.innerWidth > 980) {
    els.appShell.classList.remove("sidebar-open");
  }
}

function wireComposer() {
  els.composerTextarea.addEventListener("input", () => autoGrowTextarea(els.composerTextarea));

  els.composerTextarea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      els.composerForm.requestSubmit();
    }
  });

  els.composerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (store.get("isGenerating")) {
      stopGenerating();
      return;
    }
    const text = els.composerTextarea.value;
    if (!text.trim()) return;
    els.composerTextarea.value = "";
    autoGrowTextarea(els.composerTextarea);
    await sendUserMessage(text);
  });

  store.subscribe("change:isGenerating", (generating) => {
    els.composerTextarea.disabled = false; // keep typing enabled; only sending is gated
    els.sendBtn.disabled = !generating && !els.composerTextarea.value.trim();
  });
}

function wireModelSelect() {
  els.modelSelect.addEventListener("change", (e) => {
    const newModel = e.target.value;
    const hasMessages = store.get("messages").length > 0;

    if (hasMessages) {
      pendingModelSwitch = newModel;
      setModalOpen("modelSwitchModal", true);
      // Revert the select visually until confirmed.
      e.target.value = store.get("selectedModel");
    } else {
      selectModel(newModel);
    }
  });

  els.modelSwitchConfirm?.addEventListener("click", () => {
    if (pendingModelSwitch) {
      selectModel(pendingModelSwitch);
      els.modelSelect.value = pendingModelSwitch;
      clearConversation();
    }
    pendingModelSwitch = null;
    setModalOpen("modelSwitchModal", false);
  });

  els.modelSwitchCancel?.addEventListener("click", () => {
    pendingModelSwitch = null;
    setModalOpen("modelSwitchModal", false);
  });
}

function wireClearChat() {
  const openModal = () => {
    if (!store.get("messages").length) {
      showToast("There's nothing to clear yet.");
      return;
    }
    setModalOpen("clearModal", true);
  };
  els.clearChatBtn?.addEventListener("click", openModal);
  els.clearChatBtnNav?.addEventListener("click", openModal);

  els.clearModalConfirm?.addEventListener("click", () => {
    clearConversation();
    setModalOpen("clearModal", false);
  });
  els.clearModalCancel?.addEventListener("click", () => setModalOpen("clearModal", false));
}

function wireExportMenu() {
  els.exportDropdownBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    els.exportDropdownMenu.classList.toggle("is-open");
  });

  document.addEventListener("click", () => els.exportDropdownMenu?.classList.remove("is-open"));

  els.exportDropdownMenu?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-export-format]");
    if (!btn) return;
    const format = btn.getAttribute("data-export-format");
    const messages = store.get("messages");
    if (!messages.length) {
      showToast("There's no conversation to export yet.");
      return;
    }
    exportConversation(messages, format, store.get("selectedModel"));
    showToast(`Exported as ${format.toUpperCase()}.`);
    els.exportDropdownMenu.classList.remove("is-open");
  });
}

function wireMessageActions() {
  els.conversationInner.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    const targetId = btn.getAttribute("data-target");
    const message = getMessageById(targetId);
    if (!message) return;

    if (action === "copy") {
      const ok = await copyToClipboard(message.content);
      showToast(ok ? "Copied!" : "Couldn't copy to clipboard.");
    }

    if (action === "regenerate") {
      await regenerateMessage(targetId);
    }
  });
}

function wireRetryDelegate() {
  // The connection error card is injected dynamically, so delegate from a stable ancestor.
  els.retryHost.addEventListener("click", (e) => {
    if (e.target.id === "retryConnectionBtn") {
      refreshModels();
    }
  });
}

document.addEventListener("DOMContentLoaded", init);
