import test from 'node:test';
import assert from 'node:assert/strict';
import { initAnalytics } from '../src/analytics.js';

for (const scenario of ['new browser', 'old refusal', 'existing player', 'blocked storage', 'late configuration']) {
  test(`automatic statistics starts without a dialog: ${scenario}`, async () => {
    class Element extends EventTarget { constructor() { super(); this.hidden = true; } focus() {} }
    const ids = ['privacy-panel', 'privacy-button', 'privacy-close', 'privacy-description', 'viewport', 'again', 'game'];
    const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
    const playerId = '12345678-1234-4234-8234-123456789abc';
    const stored = new Map();
    if (scenario === 'old refusal') stored.set('firstle.analytics', JSON.stringify({ enabled: false, playerId: null, expires: Date.now() + 60_000 }));
    if (scenario === 'existing player') stored.set('firstle.analytics', JSON.stringify({ enabled: true, playerId, expires: Date.now() + 60_000 }));
    const sent = [];
    const previous = {};
    let releaseConfig;
    const pendingConfig = new Promise(resolve => { releaseConfig = resolve; });
    const globals = {
      document: { querySelector: selector => elements[selector.slice(1)] },
      localStorage: {
        getItem: key => { if (scenario === 'blocked storage') throw new Error('blocked'); return stored.get(key) ?? null; },
        setItem: (key, value) => { if (scenario === 'blocked storage') throw new Error('blocked'); stored.set(key, value); },
        removeItem: key => stored.delete(key),
      },
      fetch: async (url, options) => {
        if (url.endsWith('/config')) {
          if (scenario === 'late configuration') await pendingConfig;
          return { ok: true, json: async () => ({ enabled: true, protocol: 2, collection: 'automatic', ipMode: 'full' }) };
        }
        sent.push(JSON.parse(options.body)); return { ok: true };
      },
      setInterval: () => 1,
    };
    for (const [key, value] of Object.entries(globals)) { previous[key] = globalThis[key]; globalThis[key] = value; }
    try {
      let phase = 'title';
      const ui = initAnalytics({ onChange: () => ui.sync(phase, !ui.blocked) });
      await new Promise(setImmediate);
      assert.equal(ui.blocked, false, 'no automatic dialog');
      assert.notEqual(elements.viewport.inert, true);
      assert.equal(sent.length, 0, 'title screen is not a played session');
      ui.start();
      phase = 'playing'; ui.sync(phase, true);
      releaseConfig();
      await new Promise(setImmediate);
      assert.equal(sent[0].op, 'start');
      assert.equal(sent[0].version, 2);
      assert.equal('consent' in sent[0], false, 'automatic collection does not assert consent');
      assert.equal(ui.blocked, false);
      if (scenario === 'existing player') assert.equal(sent[0].playerId, playerId);
      if (scenario !== 'blocked storage') {
        assert.equal(JSON.parse(stored.get('firstle.analytics.player')).playerId, sent[0].playerId);
        assert.equal(stored.has('firstle.analytics'), false);
      }
      phase = 'paused'; ui.sync(phase, false);
      elements['privacy-button'].dispatchEvent(new Event('click'));
      assert.equal(ui.blocked, true, 'information is opened only on request');
      assert.match(elements['privacy-description'].textContent, /automatisch/);
      elements['privacy-close'].dispatchEvent(new Event('click'));
      assert.equal(ui.blocked, false);
      phase = 'playing'; ui.sync(phase, true); ui.flush();
      await new Promise(setImmediate);
      assert.equal(sent.filter(event => event.op === 'start').length, 1);
      phase = 'gameover'; ui.sync(phase, true);
      await new Promise(setImmediate);
      assert.equal(sent.at(-1).ended, true);
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
      }
    }
  });
}
