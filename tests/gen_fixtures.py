"""Generate JS parity fixtures from the NobitexTrader v5.8 Python engine.

Run: python3 tests/gen_fixtures.py
Writes tests/fixtures/parity.json with deterministic candles, indicator
series spot values, and condition-evaluation outcomes computed by the
reference Python code (core.indicators / core.conditions of v5.8).
"""
import json
import math
import os
import sys

REF = os.path.expanduser("~/workspace/nobitex-v5/nobitex-trader-v5.8")
sys.path.insert(0, REF)
from core import conditions, indicators as ind  # noqa: E402


def make_candles(n=320):
    candles = []
    price = 100.0
    t0 = 1700000000
    for i in range(n):
        drift = 0.15 * math.sin(i / 17.0) + 0.05 * math.sin(i / 5.0)
        shock = ((i * 2654435761) % 1000) / 1000.0 - 0.5
        open_ = price
        close = price * (1 + drift / 100 + shock / 60)
        high = max(open_, close) * (1 + abs(shock) / 90 + 0.002)
        low = min(open_, close) * (1 - abs(shock) / 110 + 0.001)
        vol = 1000 + (i * 7919) % 5000
        candles.append({"t": t0 + i * 86400, "o": open_, "h": high,
                        "l": low, "c": close, "v": float(vol)})
        price = close
    return candles


def spot(series):
    idx = [0, 1, 2, 5, 13, 14, 20, 26, 34, 50, 100, 200, len(series) - 2, len(series) - 1]
    return {str(i): series[i] for i in idx if 0 <= i < len(series)}


def main():
    candles = make_candles()
    closes = [c["c"] for c in candles]
    all_ind = ind.compute_all(candles)
    macd_l, macd_s, macd_h = ind.macd(closes, 8, 21, 5)
    sk, sd = ind.stochastic(candles, 9, 3)
    adx_v, pdi, mdi = ind.adx_di(candles, 10)
    bb = ind.bollinger(closes, 15, 1.8)
    dc = ind.donchian(candles, 15)
    custom = {
        "RSI7": ind.rsi(closes, 7),
        "RSI_MA_7_5_EMA": ind.rsi_ma(closes, 7, 5, "ema"),
        "ROC30": ind.roc(closes, 30),
        "ROC_MA_30_14_SMA": ind.roc_ma(closes, 30, 14, "sma"),
        "MACD_8_21": macd_l, "MACD_SIGNAL_8_21_5": macd_s, "MACD_HIST_8_21_5": macd_h,
        "STOCH_K9": sk, "STOCH_D9_3": sd,
        "ADX10": adx_v, "DI_PLUS10": pdi, "DI_MINUS10": mdi,
        "BB_MID15": bb[0], "BB_UPPER15_1.8": bb[1], "BB_LOWER15_1.8": bb[2],
        "BB_PCTB15": bb[3], "BB_WIDTH15": bb[4],
        "DC_UPPER15": dc[0], "DC_LOWER15": dc[1], "DC_BASIS15": dc[2], "DC_WIDTH15": dc[3],
        "EMA9": ind.ema(closes, 9), "SMA9": ind.sma(closes, 9),
        "HH15": ind.highest_high(candles, 15), "LL15": ind.lowest_low(candles, 15),
        "OBV_MA_EMA10": ind.obv_ma(candles, 10, "ema"),
        "CCI_MA_10_6_EMA": ind.cci_ma(candles, 10, 6, "ema"),
        "ATR7": ind.atr(candles, 7), "MFI9": ind.mfi(candles, 9),
        "WPR9": ind.williams_r(candles, 9), "MOM5": ind.mom(closes, 5),
    }
    rulesets = {
        "rsi_cross_50_and_close_gt_ema20": {
            "mode": "combined", "logic": "AND",
            "conditions": [
                {"left": {"kind": "indicator", "name": "RSI", "params": {"period": 14}},
                 "op": "crosses_above", "right": {"kind": "number", "value": 50}},
                {"left": {"kind": "price", "field": "close"},
                 "op": "gt", "right": {"kind": "ema", "period": 20}},
            ]},
        "macd_cross_signal_or_rsi_lt_30": {
            "mode": "combined", "logic": "OR",
            "conditions": [
                {"left": {"kind": "indicator", "name": "MACD", "params": {"fast": 12, "slow": 26}},
                 "op": "crosses_above",
                 "right": {"kind": "indicator", "name": "MACD_SIGNAL",
                           "params": {"fast": 12, "slow": 26, "signal": 9}}},
                {"left": {"kind": "indicator", "name": "RSI", "params": {"period": 14}},
                 "op": "lt", "right": {"kind": "number", "value": 30}},
            ]},
        "close_cross_donchian_upper": {
            "mode": "single", "logic": "AND",
            "conditions": [
                {"left": {"kind": "price", "field": "close"},
                 "op": "crosses_above",
                 "right": {"kind": "indicator", "name": "DONCHIAN_UPPER", "params": {"period": 20}}},
            ]},
        "roc_above_own_ma": {
            "mode": "single", "logic": "AND",
            "conditions": [
                {"left": {"kind": "indicator", "name": "ROC", "params": {"period": 30}},
                 "op": "gt",
                 "right": {"kind": "own_ma", "ma_period": 14, "ma_type": "ema"}},
            ]},
        "mom_cross_below_zero": {
            "mode": "single", "logic": "AND",
            "conditions": [
                {"left": {"kind": "indicator", "name": "MOM", "params": {"period": 10}},
                 "op": "crosses_below", "right": {"kind": "number", "value": 0}},
            ]},
        "atrpct_between_via_two_conds": {
            "mode": "combined", "logic": "AND",
            "conditions": [
                {"left": {"kind": "indicator", "name": "ATR_PCT", "params": {"period": 14}},
                 "op": "gte", "right": {"kind": "number", "value": 0.2}},
                {"left": {"kind": "indicator", "name": "ATR_PCT", "params": {"period": 14}},
                 "op": "lte", "right": {"kind": "number", "value": 8}},
            ]},
    }
    evals = {}
    for name, rs in rulesets.items():
        fired, details = conditions.evaluate_ruleset(rs, candles)
        evals[name] = {
            "fired": bool(fired),
            "details": [{k: d.get(k) for k in
                         ("ok", "left_now", "left_prev", "right_now", "right_prev")}
                        for d in details],
            "sentence": conditions.describe_ruleset_sentence(rs),
            "condition_texts": [conditions.describe_condition(c)
                                for c in rs["conditions"]],
        }
    out = {
        "candles": candles,
        "indicators": {k: spot(v) for k, v in all_ind.items()},
        "custom": {k: spot(v) for k, v in custom.items()},
        "rulesets": rulesets,
        "evals": evals,
    }
    path = os.path.join(os.path.dirname(__file__), "fixtures", "parity.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print("wrote", path)
    for name, ev in evals.items():
        print(name, "fired=", ev["fired"], "|", ev["sentence"])


if __name__ == "__main__":
    main()
