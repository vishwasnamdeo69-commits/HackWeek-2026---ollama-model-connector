// ============================================================
// OllamaChat — markdown.js
// Thin wrapper around the vendored marked.js + highlight.js
// libraries. Produces sanitized-enough HTML for chat bubbles,
// with labeled, copyable code blocks.
// ============================================================

let configured = false;

function ensureConfigured() {
  if (configured) return;
  if (typeof window.marked === "undefined") {
    console.error("[markdown] marked.js failed to load from /vendor.");
    return;
  }

  const renderer = new window.marked.Renderer();

  renderer.code = (code, infostring) => {
    const lang = (infostring || "").trim().split(/\s+/)[0];
    let highlighted;
    let langLabel = lang || "text";

    try {
      if (lang && window.hljs?.getLanguage(lang)) {
        highlighted = window.hljs.highlight(code, { language: lang }).value;
      } else if (window.hljs) {
        const auto = window.hljs.highlightAuto(code);
        highlighted = auto.value;
        langLabel = auto.language || "text";
      } else {
        highlighted = escapeForHtml(code);
      }
    } catch {
      highlighted = escapeForHtml(code);
    }

    return `<pre><span class="code-block-label">${langLabel}</span><button class="code-copy-btn" data-copy-code type="button" aria-label="Copy code">Copy</button><code class="hljs language-${langLabel}">${highlighted}</code></pre>`;
  };

  window.marked.setOptions({
    renderer,
    breaks: true,
    gfm: true,
  });

  configured = true;
}

function escapeForHtml(str = "") {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Render a raw markdown string to HTML for insertion into a message bubble. */
export function renderMarkdown(raw = "") {
  ensureConfigured();
  if (typeof window.marked === "undefined") {
    return `<p>${escapeForHtml(raw)}</p>`;
  }
  try {
    return window.marked.parse(raw);
  } catch (err) {
    console.error("[markdown] parse failed", err);
    return `<p>${escapeForHtml(raw)}</p>`;
  }
}
