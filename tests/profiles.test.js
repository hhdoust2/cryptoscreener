const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers');

const ctx = load('indicators.js', 'conditions.js', 'scan.js', 'profiles.js');

function memStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
  };
}

test('profiles: default profile exists and is the scan profile', () => {
  const s = memStorage();
  const list = ctx.$('listProfiles')(s);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'پروفایل اصلی');
  assert.equal(ctx.$('scanProfile')(s).id, list[0].id);
});

test('profiles: add/copy/rename/delete with guards', () => {
  const s = memStorage();
  const addProfile = ctx.$('addProfile');
  const p2 = addProfile(s, 'روند صعودی');
  assert.equal(ctx.$('listProfiles')(s).length, 2);
  assert.throws(() => addProfile(s, 'روند صعودی'));
  const copy = ctx.$('copyProfile')(s, p2.id);
  assert.ok(copy.name.includes('کپی'));
  ctx.$('renameProfile')(s, copy.id, 'نسخهٔ دوم');
  assert.equal(ctx.$('getProfile')(s, copy.id).name, 'نسخهٔ دوم');
  ctx.$('setScanProfile')(s, copy.id);
  assert.equal(ctx.$('scanProfile')(s).id, copy.id);
  ctx.$('deleteProfile')(s, copy.id);
  assert.notEqual(ctx.$('scanProfile')(s).id, copy.id);
  ctx.$('deleteProfile')(s, p2.id);
  assert.throws(() => ctx.$('deleteProfile')(s, ctx.$('listProfiles')(s)[0].id));
});

test('profiles: save ruleset unifies shared params and persists', () => {
  const s = memStorage();
  const p = ctx.$('listProfiles')(s)[0];
  const rs = {
    mode: 'single', logic: 'AND', timeframe: '4h', candle_mode: 'live',
    conditions: [{
      left: { kind: 'indicator', name: 'MACD', params: { fast: 8, slow: 21 } },
      op: 'crosses_above',
      right: { kind: 'indicator', name: 'MACD_SIGNAL', params: { fast: 12, slow: 26, signal: 5 } },
    }],
  };
  ctx.$('saveProfileRuleset')(s, p.id, rs);
  const saved = ctx.$('getProfile')(s, p.id).ruleset;
  assert.equal(saved.conditions[0].right.params.fast, 8);
  assert.equal(saved.conditions[0].right.params.slow, 21);
  assert.equal(saved.conditions[0].right.params.signal, 5);
  assert.equal(saved.timeframe, '4h');
});

test('profiles: export/import round-trip and bad file rejection', () => {
  const s = memStorage();
  ctx.$('addProfile')(s, 'تست');
  const text = ctx.$('exportProfilesJson')(s);
  const s2 = memStorage();
  ctx.$('importProfilesJson')(s2, text);
  assert.equal(ctx.$('listProfiles')(s2).length, 2);
  assert.throws(() => ctx.$('importProfilesJson')(s2, '{bad json'));
  assert.throws(() => ctx.$('importProfilesJson')(s2, '{"profiles":[]}'));
});

test('manual symbols persist', () => {
  const s = memStorage();
  ctx.$('setManualSymbols')(s, ['btc', 'ETH', 'btc']);
  assert.deepEqual(ctx.$('getManualSymbols')(s), ['BTC', 'ETH']);
});
