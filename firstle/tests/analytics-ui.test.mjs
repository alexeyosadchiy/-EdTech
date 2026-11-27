import test from 'node:test';
import assert from 'node:assert/strict';
import { initAnalytics } from '../src/analytics.js';

test('consent UI sends no events before permission; rejecting or revoking keeps playing possible', async () => {
  class Element extends EventTarget { constructor() { super(); this.hidden = true; } focus() {} }
  const ids = ['privacy-panel', 'privacy-button', 'privacy-accept', 'privacy-reject', 'privacy-description', 'viewport', 'again', 'game'];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  const stored = new Map();
  const sent = [];
  const previous = {};
  const globals = {
    document: { querySelector: selector => elements[selector.slice(1)] },
    localStorage: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) },
    fetch: async (url, options) => {
      if (url.endsWith('/config')) return { ok: true, json: async () => ({ enabled: true, policy: 'firstle-analytics-1', ipMode: 'full' }) };
      sent.push(JSON.parse(options.body)); return { ok: true };
    },
    setInterval: () => 1, clearInterval: () => {},
  };
  for (const [key, value] of Object.entries(globals)) { previous[key] = globalThis[key]; globalThis[key] = value; }
  try {
    let updates = 0;
    const ui = initAnalytics({ onChange: () => updates++ });
    await new Promise(setImmediate);
    assert.equal(ui.blocked, true);
    assert.equal(elements.viewport.inert, true);
    assert.equal(sent.length, 0);
    ui.sync('playing', true); ui.flush();
    assert.equal(sent.length, 0);
    elements['privacy-reject'].dispatchEvent(new Event('click'));
    assert.equal(ui.blocked, false);
    assert.equal(elements.viewport.inert, false);
    ui.start(); ui.sync('playing', true); ui.flush();
    assert.equal(sent.length, 0);
    ui.sync('paused', false);
    elements['privacy-button'].dispatchEvent(new Event('click'));
    elements['privacy-accept'].dispatchEvent(new Event('click'));
    assert.equal(ui.blocked, false);
    ui.start(); ui.sync('playing', true);
    await new Promise(setImmediate);
    assert.equal(sent[0].op, 'start');
    assert.equal(sent[0].consent, 'firstle-analytics-1');
    ui.sync('paused', false);
    elements['privacy-button'].dispatchEvent(new Event('click'));
    elements['privacy-reject'].dispatchEvent(new Event('click'));
    await new Promise(setImmediate);
    const count = sent.length;
    ui.start(); ui.sync('playing', true); ui.flush();
    await new Promise(setImmediate);
    assert.equal(sent.length, count);
    assert.ok(updates >= 4);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});
