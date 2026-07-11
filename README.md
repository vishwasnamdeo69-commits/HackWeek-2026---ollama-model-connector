# OllamaChat

**A premium, desktop-inspired chat client for locally running Ollama models.**

OllamaChat brings the polish of ChatGPT Desktop, Claude, or Cursor Chat to your local LLMs — no cloud, no accounts, no data leaving your machine. It talks directly to a local [Ollama](https://ollama.com) server, streams responses token-by-token, and remembers your conversation between sessions.

![status](https://img.shields.io/badge/status-active-34D399) ![license](https://img.shields.io/badge/license-MIT-7C86FF) ![stack](https://img.shields.io/badge/stack-vanilla%20JS%20%2F%20ES%20Modules-A78BFA)

<p align="center"><em>📸 Screenshot placeholder — add a shot of the main chat view here (dark UI, streaming response, model selector).</em></p>
<p align="center"><em>📸 Screenshot placeholder — add a shot of the empty state / connection-offline card here.</em></p>
<p align="center"><em>🎬 Demo video placeholder — link a short clip showing a full conversation, model switch, and export.</em></p>

---

## Features

- **Local-first** — every request goes straight from your browser to `http://localhost:11434`. Nothing is sent anywhere else.
- **Live model discovery** — installed models are fetched from `GET /api/tags` and listed in a dropdown; switching models starts a clean context.
- **True token streaming** — consumes Ollama's newline-delimited JSON stream from `POST /api/chat` and appends tokens as they arrive (no fake typing effects).
- **Markdown & syntax highlighting** — paragraphs, lists, tables, blockquotes, inline code, and labeled, copyable fenced code blocks via `marked.js` + `highlight.js`.
- **Conversation memory** — history, the selected model, and sidebar preferences persist in `localStorage` and restore automatically on reload.
- **Message actions** — copy any message, regenerate any assistant reply, per-code-block copy buttons.
- **Export** — download the conversation as Markdown, plain text, or JSON, complete with timestamps.
- **Connection awareness** — a live status pulse (🟢 connected · 🟡 connecting · 🔴 offline) with a friendly retry flow when Ollama isn't reachable or no models are installed.
- **Accessible by default** — semantic HTML, keyboard navigation, ARIA labeling, visible focus states, and full `prefers-reduced-motion` support.
- **Fully responsive** — collapsible desktop sidebar, an off-canvas sidebar on tablet/mobile, and a touch-friendly composer.

---

## Tech stack

| Layer | Choice |
|---|---|
| Markup / styling | Hand-written HTML5 + CSS3 (no framework, no build step) |
| Logic | Vanilla JavaScript, ES Modules |
| Markdown | [marked.js](https://marked.js.org/) (vendored) |
| Syntax highlighting | [highlight.js](https://highlightjs.org/) (vendored, Atom One Dark theme) |
| Fonts | Inter (body), Manrope (display), JetBrains Mono (code) |
| AI runtime | [Ollama](https://ollama.com), running entirely on your machine |

No React, no Vue, no Bootstrap/Tailwind, no bundler — open the folder with any static server and it runs.

---

## Getting started

### 1. Install Ollama

Download and install Ollama from **[ollama.com](https://ollama.com)**, then start the server:

```bash
ollama serve
```

### 2. Pull a model

```bash
ollama pull llama3
```

Any installed model works — `mistral`, `gemma3`, `phi3`, `deepseek-r1`, `qwen2.5`, and so on. OllamaChat detects whatever you have installed automatically.

### 3. Serve the app locally

Because this project uses ES Modules, it needs to be served over HTTP (not opened as a `file://` URL). Any static server works:

```bash
# Python
python -m http.server 8080

# Node
npx serve -l 8080
```

### 4. Open it

Visit **http://localhost:8080** in your browser. If Ollama is running with at least one model pulled, you should see it appear in the model selector within a second or two.

---

## Folder structure

```text
OllamaChat/
├── index.html
├── README.md
├── LICENSE
├── css/
│   ├── variables.css      Design tokens (color, type, spacing, motion)
│   ├── base.css           Resets, global typography, focus states
│   ├── layout.css         App shell grid: navbar, sidebar, main column
│   ├── components.css     Buttons, bubbles, composer, modals, toasts…
│   ├── animations.css     Keyframes
│   └── responsive.css     Breakpoint overrides
├── js/
│   ├── app.js             Bootstraps the app, wires DOM events
│   ├── api.js             Ollama HTTP + streaming client
│   ├── chat.js            Conversation flow (send / stream / regenerate)
│   ├── models.js          Model discovery & selection
│   ├── renderer.js        All direct DOM writes
│   ├── markdown.js        marked.js + highlight.js configuration
│   ├── storage.js         localStorage persistence
│   ├── exporter.js        Markdown / TXT / JSON export
│   ├── state.js           Tiny centralized store with pub/sub
│   ├── utils.js           Shared helpers (ids, clipboard, downloads…)
│   └── constants.js       Endpoints, storage keys, shared config
├── assets/
│   ├── icons/
│   └── illustrations/
└── vendor/
    ├── marked.min.js
    ├── highlight.min.js
    └── hljs-theme.min.css
```

---

## Architecture

**Data flow:**

```
User input → chat.js → api.js (POST /api/chat, stream:true)
                              ↓
                    ReadableStream reader decodes
                    newline-delimited JSON chunks
                              ↓
                 onToken() callback appends text
                              ↓
                    renderer.js updates the DOM
                    incrementally as tokens arrive
                              ↓
              chat.js persists the finished message
                    via storage.js → localStorage
```

Each module has one job:

- **state.js** holds the single in-memory source of truth (messages, connection status, selected model, UI flags) and notifies subscribers on change.
- **api.js** is the only file that talks to Ollama. It normalizes errors into an `OllamaError` with a `kind` (`offline`, `timeout`, `http`, `unknown`) so the UI can react appropriately.
- **chat.js** owns the conversation lifecycle: sending a turn, streaming the reply, regenerating, and clearing — but never touches the DOM directly.
- **renderer.js** is the only file that writes to the DOM. Everything else describes *what* happened; this decides *how it looks*.
- **models.js** fetches installed models and manages switching (which intentionally starts a fresh context, per the product spec).
- **storage.js** wraps `localStorage` with try/catch guards so a full quota or private-browsing mode never crashes the app.

### Streaming implementation

Ollama's `/api/chat` endpoint returns a stream of newline-delimited JSON objects, each containing a `message.content` fragment and a final object with `done: true`. `api.js` reads the response body via `ReadableStream.getReader()`, decodes chunks incrementally, splits on newlines, and parses each complete line as JSON — buffering any partial line until the next chunk completes it. Each parsed fragment is handed to an `onToken` callback, which `chat.js` uses to append to the in-progress assistant message and re-render it live, including a blinking streaming cursor.

### Model selection

`GET /api/tags` returns the list of models pulled locally. The dropdown is repopulated on load and polled periodically (every 15s, paused while generating) so newly pulled models appear without a refresh. Selecting a different model while a conversation exists prompts a confirmation modal, since switching models starts a new context — matching real desktop AI clients.

### Markdown rendering

`markdown.js` configures a single `marked.js` instance with a custom code-block renderer: each fenced block is language-detected (or highlighted via `highlight.js`'s auto-detection), labeled with its language, and given a "Copy" button wired up after render.

### LocalStorage strategy

Three keys are used: the full conversation array, the selected model name, and a small preferences object (currently just sidebar-collapsed state). All reads/writes go through `storage.js`, which never throws — it degrades to an empty/default value if storage is unavailable.

---

## Accessibility

- Semantic landmarks (`header`, `aside`, `main`, `footer`) and a skip link to the composer.
- Full keyboard support: tab through the sidebar, model selector, composer, and message actions; `Enter` sends, `Shift+Enter` inserts a newline.
- ARIA roles/labels on the connection status, modals (`role="dialog"`, `aria-modal`), toasts (`role="status"`), and the conversation region (`aria-live="polite"`).
- Visible focus rings via `:focus-visible` throughout.
- `prefers-reduced-motion` disables/shortens all animation.

---

## Performance notes

- The assistant message DOM node is created once per turn and mutated in place as tokens stream in — no re-creation, no full-list re-render.
- Auto-scroll only fires when the user is already near the bottom of the conversation, so scrolling up to read history isn't interrupted mid-stream.
- Markdown/highlighting runs on the accumulated text per token batch, not per character, keeping re-renders cheap even on fast local models.

---

## Testing every feature

1. **Connection status** — stop `ollama serve`; the app should show a red "Ollama offline" pulse and a friendly retry card. Start it again and click **Retry connection**.
2. **Model list** — run `ollama pull <model>` while the app is open; within ~15s (or after a manual retry) it should appear in the dropdown.
3. **Streaming** — send a message and confirm tokens appear progressively with a blinking cursor, not all at once.
4. **Markdown** — ask for a code block, a table, and a numbered list; confirm syntax highlighting and the code "Copy" button work.
5. **Copy / Regenerate** — hover an assistant message to reveal actions; confirm both work.
6. **Model switch** — with an active conversation, change the model; confirm the confirmation modal appears and clears the chat only if confirmed.
7. **Clear chat** — confirm the modal, the toast, and that the selected model is preserved afterward.
8. **Export** — try Markdown, TXT, and JSON downloads and confirm their contents.
9. **Persistence** — refresh the page mid-conversation; messages and the selected model should restore.
10. **Responsive** — resize to a mobile width; the sidebar should become an off-canvas panel toggled from the navbar.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Ollama isn't running" card on load | Run `ollama serve` in a terminal and keep it open, then click **Retry connection**. |
| Model dropdown says "No models installed" | Run `ollama pull llama3` (or any model), then retry. |
| CORS / network errors in the console | Ollama must be reachable at `http://localhost:11434`; if you changed `OLLAMA_HOST`, update `OLLAMA_BASE_URL` in `js/constants.js` to match. |
| Blank page / module errors | You must serve the folder over HTTP (`python -m http.server`, `npx serve`, etc.) — ES Modules don't load from `file://`. |
| Streaming feels chunky on a slow machine | This reflects the model's real token rate — there's no artificial delay or fake typing effect in this client. |

---

## Known limitations

- Single active conversation (no multi-thread history browser yet — see below).
- Attachments/drag-and-drop context files are present in the UI as a disabled placeholder, per the current scope.
- No authentication or multi-user support — this is a local, single-user client by design.

## Future improvements

- Multiple saved conversations with search
- Theme toggle (light/dark)
- Token usage estimation
- Prompt template library
- Drag-and-drop markdown files as context
- Chat renaming
- Additional keyboard shortcuts
- PWA / installable support

---

## License

MIT — see [LICENSE](./LICENSE).

## Credits

Built for HackWeek 2026. Powered by [Ollama](https://ollama.com), [marked.js](https://marked.js.org/), and [highlight.js](https://highlightjs.org/).
