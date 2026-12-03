import {
  SAVE_KEY,
  parseSave,
  serializeSave,
} from './saveSchema.js';

const DEFAULT_DEBOUNCE_MS = 1200;
const DEFAULT_INTERVAL_MS = 30000;

function resolveStorage() {
  try {
    return typeof globalThis.localStorage === 'undefined'
      ? null
      : globalThis.localStorage;
  } catch {
    return null;
  }
}

function isQuotaError(error) {
  return Boolean(
    error &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014),
  );
}

/**
 * Browser timer functions are Web IDL operations on the global object and throw
 * "Illegal invocation" when called with a different `this`. They are stored on
 * the instance for testability, so bind them to the global object once.
 */
function bindToGlobal(fn) {
  return typeof fn === 'function' ? fn.bind(globalThis) : fn;
}

/**
 * localStorage-backed save controller. Serialization, migration and validation
 * live in saveSchema.js; this class only owns storage access, debouncing,
 * periodic autosave and status reporting.
 */
export class SaveSystem {
  constructor({
    storage,
    key = SAVE_KEY,
    debounceMs = DEFAULT_DEBOUNCE_MS,
    intervalMs = DEFAULT_INTERVAL_MS,
    onStatusChange = null,
    onError = null,
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
  } = {}) {
    this.storage = storage === undefined ? resolveStorage() : storage;
    this.key = key;
    this.debounceMs = debounceMs;
    this.intervalMs = intervalMs;
    this.onStatusChange = onStatusChange;
    this.onError = onError;
    this.setTimeoutFn = bindToGlobal(setTimeoutFn);
    this.clearTimeoutFn = bindToGlobal(clearTimeoutFn);
    this.setIntervalFn = bindToGlobal(setIntervalFn);
    this.clearIntervalFn = bindToGlobal(clearIntervalFn);

    this.status = null;
    this.dirty = false;
    this.blocked = false;
    this.blockReason = null;
    this.pendingTimer = null;
    this.intervalTimer = null;
    this.getData = null;
    this.lastSavedAt = null;
    this.lastError = null;
  }

  isAvailable() {
    return Boolean(
      this.storage &&
      typeof this.storage.getItem === 'function' &&
      typeof this.storage.setItem === 'function' &&
      typeof this.storage.removeItem === 'function',
    );
  }

  setStatus(status) {
    if (this.status === status) {
      return;
    }

    this.status = status;
    this.onStatusChange?.(status, this);
  }

  getStatus() {
    return this.status;
  }

  setBlocked(blocked, reason = null) {
    this.blocked = Boolean(blocked);
    this.blockReason = reason;

    if (this.blocked && this.pendingTimer !== null) {
      this.clearTimeoutFn(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  hasSave() {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      return this.storage.getItem(this.key) !== null;
    } catch {
      return false;
    }
  }

  /** Reads and validates the stored save without touching live game systems. */
  load() {
    if (!this.isAvailable()) {
      this.setStatus('unavailable');
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Browser storage is unavailable, so no save can be loaded.',
      };
    }

    let raw;

    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.lastError = error;
      this.setStatus('failed');
      this.onError?.(error);
      return {
        ok: false,
        reason: 'storage',
        message: 'Browser storage could not be read.',
      };
    }

    if (raw === null) {
      this.setStatus('idle');
      return {
        ok: false,
        reason: 'missing',
        message: 'No saved game was found.',
      };
    }

    const result = parseSave(raw);

    if (!result.ok) {
      this.setStatus('failed');
      return result;
    }

    this.lastSavedAt = result.data.savedAt;
    this.lastError = null;
    this.setStatus('saved');
    return result;
  }

  /** Validates and writes a save document. Invalid data is never written. */
  save(data) {
    if (!this.isAvailable()) {
      this.setStatus('unavailable');
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Browser storage is unavailable, so progress cannot be saved.',
      };
    }

    const serialized = serializeSave(data);

    if (!serialized.ok) {
      this.setStatus('failed');
      return {
        ...serialized,
        message: 'Save data was not written because it is invalid.',
      };
    }

    this.setStatus('saving');

    try {
      this.storage.setItem(this.key, serialized.json);
      this.dirty = false;
      this.lastSavedAt = serialized.data.savedAt;
      this.lastError = null;
      this.setStatus('saved');
      return {
        ok: true,
        data: serialized.data,
        bytes: serialized.json.length,
        message: 'Game saved.',
      };
    } catch (error) {
      this.lastError = error;
      this.setStatus('failed');
      this.onError?.(error);
      return {
        ok: false,
        reason: isQuotaError(error) ? 'quota' : 'storage',
        message: isQuotaError(error)
          ? 'Browser storage is full, so progress could not be saved.'
          : 'Browser storage could not be written.',
      };
    }
  }

  /** Captures data lazily from the supplied function and saves immediately. */
  saveNow(getData) {
    let data;

    try {
      data = typeof getData === 'function' ? getData() : getData;
    } catch (error) {
      this.lastError = error;
      this.setStatus('failed');
      this.onError?.(error);
      return {
        ok: false,
        reason: 'capture',
        message: 'The current game state could not be captured.',
      };
    }

    return this.save(data);
  }

  /** Marks progress dirty and schedules a debounced write. */
  markDirty(getData) {
    if (typeof getData === 'function') {
      this.getData = getData;
    }

    this.dirty = true;

    if (this.blocked) {
      return { ok: false, reason: 'blocked' };
    }

    this.schedule();
    return { ok: true };
  }

  schedule() {
    if (this.pendingTimer !== null) {
      this.clearTimeoutFn(this.pendingTimer);
    }

    this.pendingTimer = this.setTimeoutFn(() => {
      this.pendingTimer = null;
      this.flush();
    }, this.debounceMs);
  }

  /** Writes pending changes immediately, if there are any. */
  flush() {
    if (this.blocked) {
      return { ok: false, reason: 'blocked', skipped: true };
    }

    if (!this.dirty) {
      return { ok: true, skipped: true };
    }

    return this.saveNow(this.getData);
  }

  /** Starts a bounded periodic save so player movement is not lost. */
  startAutoSave(getData) {
    if (typeof getData === 'function') {
      this.getData = getData;
    }

    if (this.intervalTimer !== null) {
      return;
    }

    this.intervalTimer = this.setIntervalFn(() => {
      if (this.blocked) {
        return;
      }

      this.saveNow(this.getData);
    }, this.intervalMs);
  }

  stopAutoSave() {
    if (this.intervalTimer !== null) {
      this.clearIntervalFn(this.intervalTimer);
      this.intervalTimer = null;
    }

    if (this.pendingTimer !== null) {
      this.clearTimeoutFn(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  /** Removes only this game's save key. */
  clear() {
    this.dirty = false;

    if (this.pendingTimer !== null) {
      this.clearTimeoutFn(this.pendingTimer);
      this.pendingTimer = null;
    }

    if (!this.isAvailable()) {
      this.setStatus('unavailable');
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Browser storage is unavailable, so the save could not be cleared.',
      };
    }

    try {
      this.storage.removeItem(this.key);
      this.lastSavedAt = null;
      this.lastError = null;
      this.setStatus('idle');
      return { ok: true, message: 'Saved progress cleared.' };
    } catch (error) {
      this.lastError = error;
      this.setStatus('failed');
      this.onError?.(error);
      return {
        ok: false,
        reason: 'storage',
        message: 'The saved game could not be cleared.',
      };
    }
  }

  dispose() {
    this.stopAutoSave();
  }
}
