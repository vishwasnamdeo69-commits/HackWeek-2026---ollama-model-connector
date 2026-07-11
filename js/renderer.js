// ============================================================
// OllamaChat — renderer.js
// Owns all direct DOM writes. Other modules describe *what*
// happened; this module decides *how* it looks on screen.
// ============================================================

import { renderMarkdown } from "./markdown.js";
import { formatTime, copyToClipboard } from "./utils.js";
import { CONNECTION_LABELS } from "./constants.js";

const dom = {
  conversationInner: document.getElementById("conversationInner"),
  conversationArea: document.getElementById("conversationArea"),
  emptyState: document.getElementById("emptyState"),
  pulseStatuses: () => document.querySelectorAll("[data-pulse-status]"),
  currentModelLabels: () => document.querySelectorAll("[data-current-model]"),
  modelSelect: document.getElementById("modelSelect"),
  toastRegion: document.getElementById("toastRegion"),
  sendBtn: document.getElementById("sendBtn"),
};

const icons = {
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  bot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="3"/><path d="M12 8V4M8 4h8"/><circle cx="8.5" cy="14" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14" r="1.2" fill="currentColor" stroke="none"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  regen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
};

/** Empty the conversation panel and show the empty state. */
export function showEmptyState(show) {
  dom.emptyState.style.display = show ? "flex" : "none";
  dom.conversationInner.style.display = show ? "none" : "flex";
}

/** Clear all rendered messages. */
export function clearConversationDOM() {
  dom.conversationInner.innerHTML = "";
}

function scrollToBottomIfNear() {
  const el = dom.conversationArea;
  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  const wasNear = distanceFromBottom < 240;
  if (wasNear) {
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }
  return wasNear;
}

export function scrollToBottomForce() {
  requestAnimationFrame(() => {
    dom.conversationArea.scrollTop = dom.conversationArea.scrollHeight;
  });
}

/** Build (or return existing) DOM row for a message, and populate it. */
export function renderMessage(message, { animate = true } = {}) {
  let row = document.getElementById(`msg-${message.id}`);
  const isUser = message.role === "user";

  if (!row) {
    row = document.createElement("div");
    row.id = `msg-${message.id}`;
    row.className = `msg-row ${isUser ? "user" : "assistant"}`;
    if (!animate) row.style.animation = "none";

    const avatar = document.createElement("div");
    avatar.className = `msg-avatar ${isUser ? "" : "assistant-avatar"}`;
    avatar.innerHTML = isUser ? icons.user : icons.bot;

    const col = document.createElement("div");
    col.className = "msg-col";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.setAttribute("data-role", message.role);

    const meta = document.createElement("div");
    meta.className = "msg-meta";

    col.appendChild(bubble);
    col.appendChild(meta);

    if (isUser) {
      row.appendChild(col);
      row.appendChild(avatar);
    } else {
      row.appendChild(avatar);
      row.appendChild(col);
    }

    dom.conversationInner.appendChild(row);
  }

  updateMessageContent(message);
  scrollToBottomIfNear();
  return row;
}

/** Update just the text/markdown + meta row of an already-rendered message. */
export function updateMessageContent(message) {
  const row = document.getElementById(`msg-${message.id}`);
  if (!row) return;
  const bubble = row.querySelector(".msg-bubble");
  const meta = row.querySelector(".msg-meta");

  if (message.isStreaming && !message.content) {
    bubble.innerHTML = `<span class="typing-dots" role="status" aria-label="Assistant is typing"><span></span><span></span><span></span></span>`;
  } else if (message.isStreaming) {
    bubble.innerHTML = `${renderMarkdown(message.content)}<span class="stream-cursor" aria-hidden="true"></span>`;
  } else {
    bubble.innerHTML = renderMarkdown(message.content || "");
  }

  wireCodeCopyButtons(bubble);

  meta.innerHTML = "";
  const time = document.createElement("span");
  time.textContent = formatTime(message.timestamp);
  meta.appendChild(time);

  if (!message.isStreaming && message.role === "assistant" && message.content) {
    const actions = document.createElement("span");
    actions.className = "msg-actions";
    actions.innerHTML = `
      <button class="msg-action-btn" data-action="copy" data-target="${message.id}" type="button">${icons.copy} Copy</button>
      <button class="msg-action-btn" data-action="regenerate" data-target="${message.id}" type="button">${icons.regen} Regenerate</button>
    `;
    meta.appendChild(actions);
  } else if (!message.isStreaming && message.role === "user") {
    const actions = document.createElement("span");
    actions.className = "msg-actions";
    actions.innerHTML = `<button class="msg-action-btn" data-action="copy" data-target="${message.id}" type="button">${icons.copy} Copy</button>`;
    meta.appendChild(actions);
  }
}

function wireCodeCopyButtons(scopeEl) {
  scopeEl.querySelectorAll("[data-copy-code]").forEach((btn) => {
    if (btn.dataset.wired) return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", async () => {
      const codeEl = btn.parentElement.querySelector("code");
      const ok = await copyToClipboard(codeEl?.innerText || "");
      const original = btn.textContent;
      btn.textContent = ok ? "Copied!" : "Failed";
      setTimeout(() => (btn.textContent = original), 1400);
    });
  });
}

export function removeMessageDOM(id) {
  document.getElementById(`msg-${id}`)?.remove();
}

/** Update every connection-status pill in the UI (navbar + sidebar). */
export function renderConnectionStatus(status) {
  dom.pulseStatuses().forEach((el) => {
    el.setAttribute("data-status", status);
    const label = el.querySelector(".pulse-label");
    if (label) label.textContent = CONNECTION_LABELS[status] || status;
  });
}

/** Populate the model <select> with fetched models. */
export function renderModelOptions(models, selected) {
  const select = dom.modelSelect;
  select.innerHTML = "";

  if (!models.length) {
    const opt = document.createElement("option");
    opt.textContent = "No models installed";
    opt.disabled = true;
    opt.selected = true;
    select.appendChild(opt);
    select.disabled = true;
    return;
  }

  select.disabled = false;
  models.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.name;
    opt.textContent = m.name;
    if (m.name === selected) opt.selected = true;
    select.appendChild(opt);
  });

  dom.currentModelLabels().forEach((el) => {
    el.textContent = selected || models[0]?.name || "—";
  });
}

export function updateCurrentModelLabel(name) {
  dom.currentModelLabels().forEach((el) => {
    el.textContent = name || "—";
  });
}

/** Show a transient toast message. */
export function showToast(text, { icon = "check" } = {}) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.innerHTML = `${icons[icon] || icons.check}<span>${text}</span>`;
  dom.toastRegion.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("leaving");
    toast.addEventListener("animationend", () => toast.remove(), { once: true });
  }, 2400);
}

/** Toggle a modal overlay by id. */
export function setModalOpen(modalId, open) {
  const overlay = document.getElementById(modalId);
  if (!overlay) return;
  overlay.classList.toggle("is-open", open);
  overlay.setAttribute("aria-hidden", open ? "false" : "true");
  if (open) {
    const focusable = overlay.querySelector("button, [href], input, select, textarea");
    focusable?.focus();
  }
}

export function setSendButtonState({ generating }) {
  const btn = dom.sendBtn;
  btn.classList.toggle("is-stop", generating);
  btn.setAttribute("aria-label", generating ? "Stop generating" : "Send message");
  btn.innerHTML = generating
    ? `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7M12 19V5"/></svg>`;
}

export function renderConnectionErrorCard({ title, message, showRetry = true }) {
  dom.emptyState.style.display = "none";
  dom.conversationInner.style.display = "flex";
  dom.conversationInner.innerHTML = `
    <div class="status-card" role="alert">
      <div class="status-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>
      </div>
      <h3>${title}</h3>
      <p>${message}</p>
      ${
        showRetry
          ? `<button class="btn btn-primary" id="retryConnectionBtn" type="button">Retry connection</button>`
          : ""
      }
    </div>
  `;
}
