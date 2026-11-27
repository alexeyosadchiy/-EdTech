import { STORAGE } from './config.js';

export function readBest(storage) {
  try {
    const value = Number((storage ?? globalThis.localStorage).getItem(STORAGE.best));
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch { return 0; }
}

export function saveBest(value, storage) {
  try {
    if (Number.isSafeInteger(value) && value >= 0) (storage ?? globalThis.localStorage).setItem(STORAGE.best, String(value));
  } catch { /* Play still works with storage disabled. */ }
}
