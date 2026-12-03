import { getPlotLabel } from '../farming/FarmSystem.js';

const TOAST_LIFETIME = 2300;
const TOAST_FADE = 240;

/** DOM overlay for the contextual farm prompt and toast messages. */
export class ActionPrompt {
  constructor({ prompt, toasts } = {}) {
    this.prompt = prompt ?? null;
    this.toasts = toasts ?? null;
    this.plotElement = this.prompt?.querySelector('[data-prompt-plot]') ?? null;
    this.titleElement = this.prompt?.querySelector('[data-prompt-title]') ?? null;
    this.messageElement = this.prompt?.querySelector('[data-prompt-message]') ?? null;
    this.promptSignature = null;
    this.lastToast = { message: null, at: 0 };
    this.timers = new Set();

    this.setPrompt(null, null);
  }

  setPrompt(plot, action) {
    if (!this.prompt) {
      return;
    }

    if (!plot || !action) {
      this.prompt.classList.remove('is-visible');
      this.promptSignature = null;
      return;
    }

    const signature = `${plot.id}|${action.id ?? ''}|${action.label}|${action.message}`;

    if (signature === this.promptSignature) {
      return;
    }

    this.promptSignature = signature;
    this.prompt.dataset.tone = action.tone ?? 'wait';
    this.prompt.classList.add('is-visible');

    if (this.plotElement) {
      this.plotElement.textContent = `Plot ${getPlotLabel(plot)}`;
    }

    if (this.titleElement) {
      this.titleElement.textContent = action.label;
    }

    if (this.messageElement) {
      this.messageElement.textContent = action.message;
    }
  }

  showToast(message, tone = 'info') {
    if (!this.toasts || !message) {
      return;
    }

    const now = Date.now();

    if (this.lastToast.message === message && now - this.lastToast.at < 700) {
      return;
    }

    this.lastToast = { message, at: now };

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.dataset.tone = tone;
    toast.textContent = message;
    this.toasts.appendChild(toast);

    const fadeTimer = setTimeout(() => {
      toast.classList.add('is-leaving');
      this.timers.delete(fadeTimer);
    }, TOAST_LIFETIME - TOAST_FADE);

    const removeTimer = setTimeout(() => {
      toast.remove();
      this.timers.delete(removeTimer);
    }, TOAST_LIFETIME);

    this.timers.add(fadeTimer);
    this.timers.add(removeTimer);
  }

  dispose() {
    for (const timer of this.timers) {
      clearTimeout(timer);
    }

    this.timers.clear();
    this.toasts?.replaceChildren();
  }
}
