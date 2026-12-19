// js/profiles.js — پروفایل‌های نام‌دار شرط سفارشی (معادل core/profiles.py از v5.8، ذخیره در localStorage مرورگر)
// هر پروفایل فقط شرط‌هاست + حالت (تک/ترکیبی). تایم‌فریم و حالت کندل تنظیمِ اسکن‌اند
// (v1.3.0): موقع اسکن انتخاب می‌شوند و آخرین انتخاب اسکن ذخیره می‌شود، نه داخل پروفایل.

const PROFILES_KEY = 'nobitex_scan_profiles_v1';
const DEFAULT_PROFILE_NAME = 'پروفایل اصلی';

function defaultRuleset() {
  return {
    mode: 'combined', logic: 'AND',
    conditions: [
      { left: { kind: 'indicator', name: 'RSI', params: { period: 14 } }, op: 'crosses_above', right: { kind: 'number', value: 50 } },
      { left: { kind: 'price', field: 'close' }, op: 'gt', right: { kind: 'ema', period: 20 }, join: 'AND' },
    ],
  };
}

function _newProfileId() {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function _cleanName(name) {
  return String(name || '').trim().slice(0, 60);
}

function _storage() {
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

function _stripScanContext(ruleset) {
  if (ruleset) { delete ruleset.timeframe; delete ruleset.candle_mode; }
  return ruleset;
}

function _loadState(storage) {
  const store = storage || _storage();
  let state = null;
  if (store) {
    try { state = JSON.parse(store.getItem(PROFILES_KEY) || 'null'); } catch (e) { state = null; }
  }
  if (!state || !Array.isArray(state.profiles) || !state.profiles.length) {
    const id = _newProfileId();
    state = {
      profiles: [{ id, name: DEFAULT_PROFILE_NAME, ruleset: defaultRuleset() }],
      scan_profile_id: id,
      scan_timeframe: '1D',
      scan_candle_mode: 'closed',
      manual_symbols: MANUAL_SYMBOLS.slice(),
      indicator_symbol: 'BTCUSDT',
      indicator_timeframe: '1D',
      indicator_candle_mode: 'closed',
    };
    _saveState(state, store);
  }
  // v1.3.0 migration: timeframe/candle mode used to live inside each
  // profile. They are scan settings now: the scan profile's old values
  // become the first scan defaults, then the fields leave every profile.
  let changed = false;
  const scanProf = state.profiles.find(p => p.id === state.scan_profile_id) || state.profiles[0];
  if (!state.scan_timeframe) {
    state.scan_timeframe = (scanProf.ruleset && scanProf.ruleset.timeframe) || '1D';
    changed = true;
  }
  if (!state.scan_candle_mode) {
    state.scan_candle_mode = (scanProf.ruleset && scanProf.ruleset.candle_mode) || 'closed';
    changed = true;
  }
  state.profiles.forEach(p => {
    if (p.ruleset && ('timeframe' in p.ruleset || 'candle_mode' in p.ruleset)) {
      _stripScanContext(p.ruleset);
      changed = true;
    }
  });
  if (changed) _saveState(state, store);
  return state;
}

function getScanSettings(storage) {
  const state = _loadState(storage);
  return {
    timeframe: state.scan_timeframe || '1D',
    candle_mode: state.scan_candle_mode || 'closed',
  };
}

function setScanSettings(storage, timeframe, candleMode) {
  const state = _loadState(storage);
  if (timeframe) state.scan_timeframe = timeframe;
  if (candleMode) state.scan_candle_mode = candleMode;
  _saveState(state, storage);
  return getScanSettings(storage);
}

function _saveState(state, storage) {
  const store = storage || _storage();
  if (store) store.setItem(PROFILES_KEY, JSON.stringify(state));
  return state;
}

function listProfiles(storage) { return _loadState(storage).profiles; }

function getProfile(storage, profileId) {
  return _loadState(storage).profiles.find(p => p.id === profileId) || null;
}

function scanProfile(storage) {
  const state = _loadState(storage);
  return state.profiles.find(p => p.id === state.scan_profile_id) || state.profiles[0];
}

function setScanProfile(storage, profileId) {
  const state = _loadState(storage);
  if (!state.profiles.some(p => p.id === profileId)) throw new Error('پروفایل پیدا نشد.');
  state.scan_profile_id = profileId;
  return _saveState(state, storage);
}

function uniqueName(storage, desired, excludeId) {
  const state = _loadState(storage);
  let base = _cleanName(desired) || 'پروفایل';
  let name = base, n = 2;
  while (state.profiles.some(p => p.name === name && p.id !== excludeId)) {
    name = base + ' (' + n + ')';
    n += 1;
  }
  return name;
}

function _checkName(storage, name, excludeId) {
  const clean = _cleanName(name);
  if (!clean) throw new Error('اسم پروفایل خالی است.');
  const state = _loadState(storage);
  if (state.profiles.some(p => p.name === clean && p.id !== excludeId)) {
    throw new Error('پروفایلی با اسم «' + clean + '» هست؛ اسم دیگری بگذار.');
  }
  return clean;
}

function addProfile(storage, name, baseRuleset) {
  const state = _loadState(storage);
  const clean = _checkName(storage, name);
  const profile = {
    id: _newProfileId(), name: clean,
    ruleset: _stripScanContext(JSON.parse(JSON.stringify(baseRuleset || defaultRuleset()))),
  };
  state.profiles.push(profile);
  _saveState(state, storage);
  return profile;
}

function copyProfile(storage, sourceId, newName) {
  const state = _loadState(storage);
  const src = state.profiles.find(p => p.id === sourceId);
  if (!src) throw new Error('پروفایل مبدأ پیدا نشد.');
  const name = uniqueName(storage, newName || (src.name + ' (کپی)'));
  const profile = { id: _newProfileId(), name, ruleset: JSON.parse(JSON.stringify(src.ruleset)) };
  state.profiles.push(profile);
  _saveState(state, storage);
  return profile;
}

function renameProfile(storage, profileId, newName) {
  const state = _loadState(storage);
  const profile = state.profiles.find(p => p.id === profileId);
  if (!profile) throw new Error('پروفایل پیدا نشد.');
  profile.name = _checkName(storage, newName, profileId);
  _saveState(state, storage);
  return profile;
}

function deleteProfile(storage, profileId) {
  const state = _loadState(storage);
  if (state.profiles.length <= 1) throw new Error('آخرین پروفایل را نمی‌شود حذف کرد؛ حداقل یک پروفایل باید بماند.');
  const idx = state.profiles.findIndex(p => p.id === profileId);
  if (idx < 0) throw new Error('پروفایل پیدا نشد.');
  const removed = state.profiles.splice(idx, 1)[0];
  if (state.scan_profile_id === profileId) state.scan_profile_id = state.profiles[0].id;
  _saveState(state, storage);
  return removed;
}

function saveProfileRuleset(storage, profileId, ruleset) {
  const state = _loadState(storage);
  const profile = state.profiles.find(p => p.id === profileId);
  if (!profile) throw new Error('پروفایل پیدا نشد.');
  const clean = _stripScanContext(JSON.parse(JSON.stringify(ruleset || {})));
  clean.conditions = (clean.conditions || []).map(c => unifyConditionSharedParams(c));
  profile.ruleset = clean;
  _saveState(state, storage);
  return profile;
}

function getManualSymbols(storage) {
  const state = _loadState(storage);
  return (state.manual_symbols && state.manual_symbols.length) ? state.manual_symbols.slice() : MANUAL_SYMBOLS.slice();
}

function setManualSymbols(storage, list) {
  const state = _loadState(storage);
  const out = [];
  (list || []).forEach(raw => {
    const s = String(raw || '').trim().toUpperCase();
    if (s && !out.includes(s)) out.push(s);
  });
  state.manual_symbols = out;
  return _saveState(state, storage);
}

function exportProfilesJson(storage) {
  return JSON.stringify(_loadState(storage), null, 2);
}

function importProfilesJson(storage, text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { throw new Error('فایل پشتیبان JSON معتبر نیست.'); }
  if (!parsed || !Array.isArray(parsed.profiles) || !parsed.profiles.length) {
    throw new Error('در فایل پشتیبان پروفایلی نیست.');
  }
  parsed.profiles.forEach(p => {
    if (!p.id || !p.name || !p.ruleset) throw new Error('ساختار پروفایل در فایل پشتیبان ناقص است.');
    const errs = validateRuleset(p.ruleset);
    if (errs.length) throw new Error('پروفایل «' + p.name + '» معتبر نیست: ' + errs[0]);
  });
  if (!parsed.profiles.some(p => p.id === parsed.scan_profile_id)) {
    parsed.scan_profile_id = parsed.profiles[0].id;
  }
  // Old backups carry timeframe/candle_mode inside profiles: keep them
  // only as the scan defaults, then strip them from the profiles.
  const scanProf = parsed.profiles.find(p => p.id === parsed.scan_profile_id) || parsed.profiles[0];
  if (!parsed.scan_timeframe) parsed.scan_timeframe = (scanProf.ruleset && scanProf.ruleset.timeframe) || '1D';
  if (!parsed.scan_candle_mode) parsed.scan_candle_mode = (scanProf.ruleset && scanProf.ruleset.candle_mode) || 'closed';
  parsed.profiles.forEach(p => _stripScanContext(p.ruleset));
  return _saveState(parsed, storage);
}
