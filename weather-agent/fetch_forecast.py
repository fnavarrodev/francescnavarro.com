#!/usr/bin/env python3
"""Fetch Open-Meteo ensemble + deterministic forecasts and boil them down to a
compact JSON that an LLM agent can read cheaply.

Standard library only, so the GitHub Action needs no pip install for this step.

Usage:
    python fetch_forecast.py --config config.json --out out/latest.json

Data: Open-Meteo (https://open-meteo.com), CC BY 4.0. Free for non-commercial use.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone

ENSEMBLE_URL = "https://ensemble-api.open-meteo.com/v1/ensemble"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
TZ = "Europe/Madrid"

# Variables we want. Not every model provides every variable; missing ones come
# back as null arrays (or the model rejects them), and we just skip them.
# Same view as the Wetterzentrale "850 hPa Temp. & Precipitación" ensemble chart.
# Plus the model's own snowfall (Wetterzentrale "Nevadas"), which can show snow
# before the T850 <= -5 °C rule of thumb does.
ENSEMBLE_VARS = ["temperature_850hPa", "precipitation", "snowfall"]
DETERMINISTIC_VARS = ["temperature_850hPa", "precipitation", "snowfall"]

USER_AGENT = "weather-agent/1.0 (personal, non-commercial)"


# --------------------------------------------------------------------------- http

def get_json(url: str, params: dict, retries: int = 4) -> object:
    qs = urllib.parse.urlencode(params, safe=",")
    full = f"{url}?{qs}"
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(full, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")[:300]
            # 4xx (bad variable/model) will not fix itself: fail fast.
            if 400 <= e.code < 500 and e.code != 429:
                raise RuntimeError(f"HTTP {e.code} for {full}: {body}") from e
            last_err = RuntimeError(f"HTTP {e.code}: {body}")
        except (urllib.error.URLError, TimeoutError) as e:
            last_err = e
        time.sleep(2 ** attempt * 3)
    raise RuntimeError(f"giving up on {full}: {last_err}")


def fetch_multi(url: str, locations: list[dict], params: dict, variables: list[str]) -> tuple[list[dict], list[str]]:
    """Fetch all locations in one request. If the model rejects a variable,
    drop variables one at a time until it accepts. Returns (responses, dropped)."""
    base = {
        "latitude": ",".join(str(l["lat"]) for l in locations),
        "longitude": ",".join(str(l["lon"]) for l in locations),
        "timezone": TZ,
        **params,
    }
    wanted = list(variables)
    dropped: list[str] = []
    while wanted:
        try:
            data = get_json(url, {**base, "hourly": ",".join(wanted)})
            return (data if isinstance(data, list) else [data]), dropped
        except RuntimeError as e:
            msg = str(e)
            bad = next((v for v in wanted if v in msg), None)
            if bad is None:
                raise
            wanted.remove(bad)
            dropped.append(bad)
    raise RuntimeError("model accepted none of the requested variables")


# ---------------------------------------------------------------------- stats

def _clean(xs):
    return [x for x in xs if x is not None and not (isinstance(x, float) and math.isnan(x))]


def pct(sorted_xs: list[float], q: float) -> float:
    if not sorted_xs:
        return float("nan")
    k = (len(sorted_xs) - 1) * q
    f, c = math.floor(k), math.ceil(k)
    if f == c:
        return sorted_xs[int(k)]
    return sorted_xs[f] + (sorted_xs[c] - sorted_xs[f]) * (k - f)


def summarize(values: list[float], nd: int = 1) -> dict | None:
    v = sorted(_clean(values))
    if not v:
        return None
    r = lambda x: round(x, nd)
    # mean + 10th/90th percentile is enough to read the spread; the p_* fields
    # carry the threshold probabilities. Keeps the JSON small for the agent.
    return {"mean": r(sum(v) / len(v)), "p10": r(pct(v, 0.1)), "p90": r(pct(v, 0.9))}


def frac(values: list[float], pred) -> float | None:
    v = _clean(values)
    if not v:
        return None
    return round(sum(1 for x in v if pred(x)) / len(v), 2)


# ----------------------------------------------------------- ensemble parsing

def split_members(hourly: dict, var: str) -> list[list]:
    """Open-Meteo ensemble returns `var` (control) and `var_memberNN`."""
    series = []
    for key, arr in hourly.items():
        if key == var or (key.startswith(var + "_member") and key[len(var) + 7:].isdigit()):
            if arr and any(x is not None for x in arr):
                series.append(arr)
    return series


def daily_reduce(times: list[str], arr: list, how: str) -> dict[str, float]:
    buckets: dict[str, list] = defaultdict(list)
    for t, x in zip(times, arr):
        if x is not None:
            buckets[t[:10]].append(x)
    out = {}
    for day, xs in buckets.items():
        if how == "sum":
            xs = [max(x, 0.0) for x in xs]  # interpolation can yield tiny negative precip
        if how == "min":
            out[day] = min(xs)
        elif how == "max":
            out[day] = max(xs)
        elif how == "sum":
            out[day] = sum(xs)
        else:
            out[day] = sum(xs) / len(xs)
    return out


# (variable, daily reduction per member, label in output)
DAILY_RULES = [
    ("temperature_850hPa", "min", "t850_min_c"),
    ("temperature_850hPa", "mean", "t850_mean_c"),
    ("precipitation", "sum", "precip_mm"),
    ("snowfall", "sum", "snowfall_cm"),
]


def ensemble_daily(resp: dict, th: dict) -> dict:
    hourly = resp.get("hourly", {})
    times = hourly.get("time", [])
    per_label: dict[str, list[dict[str, float]]] = {}
    n_members = 0
    for var, how, label in DAILY_RULES:
        members = split_members(hourly, var)
        if members:
            per_label[label] = [daily_reduce(times, m, how) for m in members]
            n_members = max(n_members, len(members))

    days = sorted({t[:10] for t in times})
    out_days = []
    for day in days:
        row: dict = {"date": day}
        for _var, _how, label in DAILY_RULES:
            md = per_label.get(label)
            if not md:
                continue
            vals = [m.get(day) for m in md]
            if label == "snowfall_cm":
                # Compact: written only on days when some member snows.
                v = [x for x in vals if x is not None]
                if v and max(v) >= th["snow_trace_cm"]:
                    row["snow"] = {
                        "members_ge_trace": sum(1 for x in v if x >= th["snow_trace_cm"]),
                        "members_ge_1cm": sum(1 for x in v if x >= 1.0),
                        "p_ge_trace": round(sum(1 for x in v if x >= th["snow_trace_cm"]) / len(v), 2),
                        "mean_cm": round(sum(v) / len(v), 2),
                        "max_cm": round(max(v), 1),
                    }
                continue
            summ = summarize(vals, 1)
            if summ:
                row[label] = summ
            if label == "t850_min_c":
                row["p_t850_le_cold"] = frac(vals, lambda x: x <= th["t850_cold_c"])
                row["p_t850_le_snow"] = frac(vals, lambda x: x <= th["t850_snow_c"])
            elif label == "precip_mm":
                row["p_precip_ge_wet"] = frac(vals, lambda x: x >= th["precip_wet_mm_day"])

        # Joint probability: cold enough AND wet, same member, same day. This is
        # the number that actually matters for snow in Barcelona.
        t850 = per_label.get("t850_min_c")
        pr = per_label.get("precip_mm")
        if t850 and pr and len(t850) == len(pr):
            pairs = [(a.get(day), b.get(day)) for a, b in zip(t850, pr)]
            pairs = [(a, b) for a, b in pairs if a is not None and b is not None]
            if pairs:
                hits = sum(1 for a, b in pairs if a <= th["t850_snow_c"] and b >= th["precip_wet_mm_day"])
                row["p_cold_and_wet"] = round(hits / len(pairs), 2)
        out_days.append(row)
    out = {"members": n_members, "daily": out_days}
    # Whole-forecast snow totals per member: "how many members snow at all?"
    snow = per_label.get("snowfall_cm")
    if snow:
        totals = [sum(m.values()) for m in snow]
        out["snow_total_forecast"] = {
            "members_ge_trace": sum(1 for x in totals if x >= th["snow_trace_cm"]),
            "members_ge_1cm": sum(1 for x in totals if x >= 1.0),
            "max_cm": round(max(totals), 1) if totals else 0.0,
        }
    return out


def deterministic_daily(resp: dict) -> list[dict]:
    hourly = resp.get("hourly", {})
    times = hourly.get("time", [])
    reduced = {}
    for var, how, label in DAILY_RULES:
        arr = hourly.get(var)
        if arr and any(x is not None for x in arr):
            reduced[label] = daily_reduce(times, arr, how)
    days = sorted({t[:10] for t in times})
    rows = []
    for day in days:
        row = {"date": day}
        for label, d in reduced.items():
            if day in d:
                if label == "snowfall_cm" and d[day] < 0.05:
                    continue  # only written on snowy days, like the ensembles
                row[label] = round(d[day], 1)
        rows.append(row)
    return rows


# ------------------------------------------------------------------- alerts

LEVELS = ["none", "watch", "alert"]


def assess(loc_out: dict, th: dict) -> dict:
    """Simple, explainable trigger. The LLM does the nuanced reading; this only
    decides whether it is worth pulling the full synoptic maps."""
    level = 0
    reasons = []
    for model, ens in loc_out["ensembles"].items():
        for d in ens.get("daily", []):
            p_cold = d.get("p_t850_le_snow") or 0
            p_joint = d.get("p_cold_and_wet") or 0
            mean850 = (d.get("t850_min_c") or {}).get("mean")
            if p_joint >= th["alert_min_member_fraction"] or (
                p_cold >= th["alert_min_member_fraction"] and (d.get("p_precip_ge_wet") or 0) >= 0.3
            ):
                level = max(level, 2)
                reasons.append(f"{model} {d['date']}: {int(p_cold*100)}% members T850<={th['t850_snow_c']}°C, {int(p_joint*100)}% cold+wet")
            elif p_cold >= th["watch_min_member_fraction"] or (mean850 is not None and mean850 <= th["t850_cold_c"]):
                level = max(level, 1)
                reasons.append(f"{model} {d['date']}: {int(p_cold*100)}% members T850<={th['t850_snow_c']}°C, mean T850 min {mean850}°C")
            snow = d.get("snow")
            if snow:
                n1 = snow["members_ge_1cm"] / max(ens.get("members") or 1, 1)
                if n1 >= th["alert_min_member_fraction"]:
                    level = max(level, 2)
                    reasons.append(f"{model} {d['date']}: {snow['members_ge_1cm']} members with >=1 cm of model snowfall")
                elif snow["p_ge_trace"] >= th["snow_watch_member_fraction"] or snow["members_ge_1cm"] >= 2:
                    level = max(level, 1)
                    reasons.append(f"{model} {d['date']}: {snow['members_ge_trace']} members snow (max {snow['max_cm']} cm)")
    for model, rows in loc_out.get("deterministic", {}).items():
        for r in rows:
            if (r.get("snowfall_cm") or 0) >= th["snow_det_watch_cm"]:
                level = max(level, 1)
                reasons.append(f"{model} (oper) {r['date']}: {r['snowfall_cm']} cm model snowfall")
    return {"level": LEVELS[level], "reasons": reasons[:12]}


# --------------------------------------------------------------------- main

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="config.json")
    ap.add_argument("--out", default="out/latest.json")
    args = ap.parse_args()

    with open(args.config) as f:
        cfg = json.load(f)
    th = cfg["thresholds"]
    locs = cfg["locations"]
    days = cfg.get("forecast_days", 10)

    result: dict = {
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "attribution": "Weather data by Open-Meteo.com (CC BY 4.0); ECMWF open data (CC BY 4.0)",
        "timezone": TZ,
        "thresholds": th,
        "legend": {
            "t850_min_c": "per member, daily minimum 850 hPa temperature; stats across members",
            "p_t850_le_snow": "fraction of members whose daily min T850 <= t850_snow_c",
            "p_cold_and_wet": "fraction of members with T850<=t850_snow_c AND precip>=precip_wet_mm_day the same day",
            "t850_mean_c": "per member, daily mean 850 hPa temperature; stats across members",
            "precip_mm": "per member, daily precipitation total; stats across members",
            "snow": "only on days when >=1 member has >= snow_trace_cm of model snowfall (cm, snow depth equivalent): member counts, p_ge_trace, mean_cm, max_cm",
            "snow_total_forecast": "per ensemble, members whose snowfall summed over the whole forecast reaches trace / 1 cm",
            "deterministic.snowfall_cm": "operational run's daily model snowfall, only on snowy days",
        },
        "errors": [],
        "locations": {l["id"]: {"name": l["name"], "lat": l["lat"], "lon": l["lon"], "ensembles": {}, "deterministic": {}} for l in locs},
    }

    for model in cfg["ensemble_models"]:
        try:
            resps, dropped = fetch_multi(ENSEMBLE_URL, locs, {"models": model, "forecast_days": days}, ENSEMBLE_VARS)
            for loc, resp in zip(locs, resps):
                ens = ensemble_daily(resp, th)
                if dropped:
                    ens["unavailable_vars"] = dropped
                result["locations"][loc["id"]]["ensembles"][model] = ens
        except Exception as e:  # keep going; partial data beats none
            result["errors"].append(f"ensemble {model}: {e}")

    for model in cfg["deterministic_models"]:
        try:
            resps, dropped = fetch_multi(FORECAST_URL, locs, {"models": model, "forecast_days": days}, DETERMINISTIC_VARS)
            for loc, resp in zip(locs, resps):
                result["locations"][loc["id"]]["deterministic"][model] = deterministic_daily(resp)
        except Exception as e:
            result["errors"].append(f"deterministic {model}: {e}")

    overall = 0
    for lid, lo in result["locations"].items():
        lo["assessment"] = assess(lo, th)
        overall = max(overall, LEVELS.index(lo["assessment"]["level"]))
    result["overall_level"] = LEVELS[overall]

    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {args.out}: overall_level={result['overall_level']}, errors={len(result['errors'])}")
    # Fail the job only if we got nothing at all.
    got_any = any(lo["ensembles"] or lo["deterministic"] for lo in result["locations"].values())
    return 0 if got_any else 1


if __name__ == "__main__":
    sys.exit(main())
