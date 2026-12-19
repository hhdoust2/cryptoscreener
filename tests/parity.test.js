const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const load = require('./helpers');

const ctx = load('indicators.js', 'conditions.js', 'scan.js', 'profiles.js', 'report.js');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'parity.json'), 'utf8'));
const candles = fx.candles;

function closeEnough(actual, expected, label) {
  if (expected === null) {
    assert.equal(actual, null, label + ': expected null, got ' + actual);
    return;
  }
  assert.notEqual(actual, null, label + ': expected ' + expected + ', got null');
  const tol = Math.max(1e-9, Math.abs(expected) * 1e-9);
  assert.ok(Math.abs(actual - expected) <= tol,
    label + ': expected ' + expected + ', got ' + actual);
}

test('computeAll matches Python reference (spot values)', () => {
  const all = ctx.$('computeAll')(candles);
  for (const [name, spots] of Object.entries(fx.indicators)) {
    assert.ok(all[name], 'missing series ' + name);
    for (const [idx, expected] of Object.entries(spots)) {
      closeEnough(all[name][Number(idx)], expected, name + '[' + idx + ']');
    }
  }
});

test('custom-parameter indicators match Python reference', () => {
  const closes = candles.map(c => c.c);
  const got = {
    RSI7: ctx.$('rsi')(closes, 7),
    RSI_MA_7_5_EMA: ctx.$('rsiMa')(closes, 7, 5, 'ema'),
    ROC30: ctx.$('roc')(closes, 30),
    ROC_MA_30_14_SMA: ctx.$('rocMa')(closes, 30, 14, 'sma'),
    EMA9: ctx.$('ema')(closes, 9),
    SMA9: ctx.$('sma')(closes, 9),
    HH15: ctx.$('highestHigh')(candles, 15),
    LL15: ctx.$('lowestLow')(candles, 15),
    OBV_MA_EMA10: ctx.$('obvMa')(candles, 10, 'ema'),
    CCI_MA_10_6_EMA: ctx.$('cciMa')(candles, 10, 6, 'ema'),
    ATR7: ctx.$('atr')(candles, 7),
    MFI9: ctx.$('mfi')(candles, 9),
    WPR9: ctx.$('williamsR')(candles, 9),
    MOM5: ctx.$('mom')(closes, 5),
  };
  const [ml, ms, mh] = ctx.$('macd')(closes, 8, 21, 5);
  got.MACD_8_21 = ml; got.MACD_SIGNAL_8_21_5 = ms; got.MACD_HIST_8_21_5 = mh;
  const [sk, sd] = ctx.$('stochastic')(candles, 9, 3);
  got.STOCH_K9 = sk; got.STOCH_D9_3 = sd;
  const [ax, pdi, mdi] = ctx.$('adxDi')(candles, 10);
  got.ADX10 = ax; got.DI_PLUS10 = pdi; got.DI_MINUS10 = mdi;
  const bb = ctx.$('bollinger')(closes, 15, 1.8);
  got.BB_MID15 = bb[0]; got['BB_UPPER15_1.8'] = bb[1]; got['BB_LOWER15_1.8'] = bb[2];
  got.BB_PCTB15 = bb[3]; got.BB_WIDTH15 = bb[4];
  const dc = ctx.$('donchian')(candles, 15);
  got.DC_UPPER15 = dc[0]; got.DC_LOWER15 = dc[1]; got.DC_BASIS15 = dc[2]; got.DC_WIDTH15 = dc[3];

  for (const [name, spots] of Object.entries(fx.custom)) {
    assert.ok(got[name], 'missing custom series ' + name);
    for (const [idx, expected] of Object.entries(spots)) {
      closeEnough(got[name][Number(idx)], expected, name + '[' + idx + ']');
    }
  }
});

test('ruleset evaluation matches Python reference', () => {
  const evaluateRuleset = ctx.$('evaluateRuleset');
  const describeRulesetSentence = ctx.$('describeRulesetSentence');
  const describeCondition = ctx.$('describeCondition');
  for (const [name, rs] of Object.entries(fx.rulesets)) {
    const expected = fx.evals[name];
    const { fired, details } = evaluateRuleset(rs, candles);
    assert.equal(fired, expected.fired, name + ' fired');
    assert.equal(details.length, expected.details.length, name + ' detail count');
    details.forEach((d, i) => {
      const e = expected.details[i];
      assert.equal(d.ok, e.ok, name + ' cond ' + i + ' ok');
      closeEnough(d.left_now, e.left_now, name + ' cond ' + i + ' left_now');
      closeEnough(d.right_now, e.right_now, name + ' cond ' + i + ' right_now');
      closeEnough(d.left_prev, e.left_prev, name + ' cond ' + i + ' left_prev');
      closeEnough(d.right_prev, e.right_prev, name + ' cond ' + i + ' right_prev');
    });
    assert.equal(describeRulesetSentence(rs), expected.sentence, name + ' sentence');
    rs.conditions.forEach((c, i) => {
      assert.equal(describeCondition(c), expected.condition_texts[i], name + ' text ' + i);
    });
  }
});

test('shared params unify like v5.8 (RSI period shared with RSI_MA)', () => {
  const unify = ctx.$('unifyConditionSharedParams');
  const cond = {
    left: { kind: 'indicator', name: 'RSI', params: { period: 7 } },
    op: 'gt',
    right: { kind: 'indicator', name: 'RSI_MA', params: { period: 14, ma_period: 9, ma_type: 'sma' } },
  };
  const out = unify(cond);
  assert.equal(out.right.params.period, 7);
  assert.equal(out.right.params.ma_period, 9);
});

test('validateRuleset catches own_ma on the left and empty ruleset', () => {
  const validateRuleset = ctx.$('validateRuleset');
  assert.ok(validateRuleset({ conditions: [] }).length >= 1);
  const bad = {
    conditions: [{
      left: { kind: 'own_ma', ma_period: 14, ma_type: 'ema' }, op: 'gt',
      right: { kind: 'number', value: 0 },
    }],
  };
  assert.ok(validateRuleset(bad).some(e => e.includes('میانگین خودش')));
  assert.equal(validateRuleset(ctx.$('defaultRuleset')()).length, 0);
});
