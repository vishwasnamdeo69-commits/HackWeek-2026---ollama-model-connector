// ============================================================
// OllamaChat — state.js
// Minimal centralized state container with pub/sub.
// Single source of truth for the running application.
// ============================================================

import { EventBus } from "./utils.js";
import { CONNECTION_STATUS } from "./constants.js";

const initialState = {
  connection: CONNECTION_STATUS.CONNECTING,
  models: [],
  selectedModel: null,
  messages: [], // { id, role, content, timestamp, isStreaming }
  isGenerating: false,
  sidebarCollapsed: false,
  sidebarOpenMobile: false,
};

class Store {
  constructor(state) {
    this.state = { ...state };
    this.bus = new EventBus();
  }

  get(key) {
    return key ? this.state[key] : this.state;
  }

  set(patch) {
    this.state = { ...this.state, ...patch };
    this.bus.emit("change", this.state);
    Object.keys(patch).forEach((key) => this.bus.emit(`change:${key}`, this.state[key]));
  }

  subscribe(event, handler) {
    return this.bus.on(event, handler);
  }
}

export const store = new Store(initialState);
