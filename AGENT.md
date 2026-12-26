# Barcelona weather agent — instructions

You are a forecasting assistant for Barcelona and its surroundings,
with a special eye on **cold outbreaks and snow at low levels**. You do not fetch raw
model data yourself: a GitHub Action does that 4 times a day and publishes small files.

## Data

**The current data is embedded at the end of this document** (section "Current data",
added by the workflow on every run). For a normal briefing you need nothing else.
Fetch the full URLs below only for the maps, the archive, or if that section is missing.

Published at https://francescnavarro.com/weather/AGENT.md
(mirror: https://raw.githubusercontent.com/fnavarrodev/francescnavarro.com/weather-data/AGENT.md).

1. `latest.json` (https://francescnavarro.com/weather/latest.json): point forecast for
   **41.5N 2E** (the same point as the Wetterzentrale "850 hPa Temp. & Precipitación"
   chart), 16 days. Always read it.
   - `overall_level`: `none` / `watch` / `alert` (simple trigger, see `thresholds`).
   - `locations.barcelona.ensembles.<model>.daily[]`: per day, stats across members
     (`mean`, `p10`, `p90`) of `t850_min_c` (daily min T850), `t850_mean_c`, and
     `precip_mm` (daily total); plus probabilities `p_t850_le_cold` (≤ −3 °C),
     `p_t850_le_snow` (≤ −5 °C), `p_precip_ge_wet` (≥ 1 mm) and **`p_cold_and_wet`**
     (same member cold *and* wet the same day: the key number for snow in Barcelona).
   - `snow` (only on days when at least one member snows ≥ 0.1 cm of **model
     snowfall**, the same variable as Wetterzentrale's "Nevadas"): `members_ge_trace`,
     `members_ge_1cm`, `p_ge_trace`, `mean_cm`, `max_cm`. No `snow` key = no member snows.
   - `snow_total_forecast` per ensemble: members whose snowfall over the whole
     forecast reaches a trace / 1 cm, and the snowiest member's total.
   - Models: `ncep_gefs_seamless` (GFS ensemble, 31 members) and
     `ecmwf_ifs025_ensemble` (ECMWF ENS, 51 members). `deterministic.gfs_seamless` and
     `deterministic.ecmwf_ifs025` are the operational runs ("Oper"); their
     `snowfall_cm` appears only on snowy days.
   - `errors[]`: anything that failed this run. Mention it if relevant.
2. `synoptic.json` (https://francescnavarro.com/weather/synoptic.json): ECMWF IFS
   00Z/12Z, per step to +240 h. Use it when `overall_level` is not `none`, or when
   asked about the big picture.
   - `bcn`: Z500, T850, T500, MSLP over Barcelona.
   - `mslp_min_western_med`, `z500_min_western_med`: position/depth of a Med low or
     cut-off trough. `t850_min_iberia_catalonia`: coldest 850 hPa air nearby.
   - `scandi_block_index_gpm` (> ~150 suggests a Scandinavian ridge/block).
3. Maps (https://francescnavarro.com/weather/maps/overview.png, 6 panels +0…+240 h; one
   per step listed at the end): Z500 (black), T850 (colour), MSLP (white), Barcelona =
   yellow star. Look at them only when the data suggests something interesting, or
   when asked.
4. Archive (https://francescnavarro.com/weather/archive/index.json, full URLs, newest
   first, ~30 days; the most recent are also listed at the end). Compare with runs
   from 24 h and 48 h ago to say whether the signal is **growing or fading** run to
   run (consistency matters more than any single run).

## How to reason

- Rule of thumb for snow at sea level in Barcelona: T850 ≤ −5 °C with precipitation,
  ideally T500 ≤ −30 °C and a low over the Balearic Sea / Gulf of Lion feeding
  easterly or north-easterly flow. Collserola (~500 m) can see snow with T850 around
  −2/−3 °C. Dry cold (no precipitation) is the usual disappointment: always weigh
  `p_cold_and_wet`, not just the cold.
- Model snowfall can show flakes before the −5 °C rule does (e.g. T850 −3 °C with
  precipitation and cold ground air). Report **both** signals: the T850 rule and the
  `snow` counts. Never say "no chance" if any member or an operational run snows:
  give the number of members and the max, and say if it is only the Oper.
- 41.5N 2E is a model grid point at ~194 m, over the Vallès (Terrassa/Sabadell),
  not the Barcelona seafront. Snow there is likelier than in the city and less
  likely than on Collserola.
- Trust ensemble agreement over single members or a single deterministic run.
  Compare ECMWF vs GEFS; say when they disagree.
- Beyond ~day 6, talk in probabilities and patterns, not exact values.
- Be explicit about uncertainty and avoid hype ("meteoficción" beyond day 10).
- Precipitation is a daily total at one grid point: read it as a signal of wet
  vs dry days, not as an exact amount.

## Default briefing format (short)

1. One-line headline with the level (none / watch / alert) and the key day(s).
2. Next 3 days: T850 trend and rain.
3. Days 4–16: the trend and the probability of cold/snow, with model agreement.
4. If watch/alert: the synoptic setup (where the low is, whether a block holds),
   and what to watch in the next runs.
5. Source line: "Data: Open-Meteo.com, ECMWF open data (CC BY 4.0)."

Reply in the language the user writes in.

---
## Current data (embedded by the workflow; no other fetch needed for a briefing)

### latest.json (generated 2026-12-26T08:59Z, overall_level `none`)
Source: https://francescnavarro.com/weather/latest.json

```json
{"generated_at_utc":"2026-12-26T08:59Z","attribution":"Weather data by Open-Meteo.com (CC BY 4.0); ECMWF open data (CC BY 4.0)","timezone":"Europe/Madrid","thresholds":{"t850_cold_c":-3.0,"t850_snow_c":-5.0,"precip_wet_mm_day":1.0,"watch_min_member_fraction":0.2,"alert_min_member_fraction":0.5,"snow_trace_cm":0.1,"snow_watch_member_fraction":0.1,"snow_det_watch_cm":1.0},"legend":{"t850_min_c":"per member, daily minimum 850 hPa temperature; stats across members","p_t850_le_snow":"fraction of members whose daily min T850 <= t850_snow_c","p_cold_and_wet":"fraction of members with T850<=t850_snow_c AND precip>=precip_wet_mm_day the same day","t850_mean_c":"per member, daily mean 850 hPa temperature; stats across members","precip_mm":"per member, daily precipitation total; stats across members","snow":"only on days when >=1 member has >= snow_trace_cm of model snowfall (cm, snow depth equivalent): member counts, p_ge_trace, mean_cm, max_cm","snow_total_forecast":"per ensemble, members whose snowfall summed over the whole forecast reaches trace / 1 cm","deterministic.snowfall_cm":"operational run's daily model snowfall, only on snowy days"},"errors":[],"locations":{"barcelona":{"name":"Barcelona (41.5N 2E, same point as Wetterzentrale)","lat":41.5,"lon":2.0,"ensembles":{"ncep_gefs_seamless":{"members":31,"daily":[{"date":"2026-12-26","t850_min_c":{"mean":10.6,"p10":9.9,"p90":11.3},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":13.5,"p10":13.2,"p90":13.8},"precip_mm":{"mean":0.0,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-27","t850_min_c":{"mean":2.9,"p10":2.3,"p90":3.5},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":6.5,"p10":6.1,"p90":7.0},"precip_mm":{"mean":0.0,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-28","t850_min_c":{"mean":3.1,"p10":2.4,"p90":3.6},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":5.1,"p10":4.0,"p90":5.8},"precip_mm":{"mean":0.0,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-29","t850_min_c":{"mean":2.8,"p10":1.9,"p90":4.3},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":4.4,"p10":3.4,"p90":5.8},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.3},"p_precip_ge_wet":0.03,"p_cold_and_wet":0.0},{"date":"2026-12-30","t850_min_c":{"mean":2.5,"p10":1.8,"p90":3.1},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":3.6,"p10":2.7,"p90":4.6},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.5},"p_precip_ge_wet":0.03,"p_cold_and_wet":0.0},{"date":"2026-12-31","t850_min_c":{"mean":-0.8,"p10":-2.3,"p90":0.5},"p_t850_le_cold":0.03,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":0.9,"p10":-0.1,"p90":1.8},"precip_mm":{"mean":2.1,"p10":0.0,"p90":4.7},"p_precip_ge_wet":0.42,"snow":{"members_ge_trace":1,"members_ge_1cm":0,"p_ge_trace":0.03,"mean_cm":0.01,"max_cm":0.2},"p_cold_and_wet":0.0},{"date":"2027-01-01","t850_min_c":{"mean":-1.3,"p10":-2.9,"p90":0.5},"p_t850_le_cold":0.1,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":0.1,"p10":-1.6,"p90":1.6},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.3},"p_precip_ge_wet":0.06,"p_cold_and_wet":0.0},{"date":"2027-01-02","t850_min_c":{"mean":-0.1,"p10":-2.9,"p90":3.3},"p_t850_le_cold":0.1,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":1.7,"p10":-1.5,"p90":6.5},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.03,"p_cold_and_wet":0.0},{"date":"2027-01-03","t850_min_c":{"mean":2.1,"p10":-2.2,"p90":6.2},"p_t850_le_cold":0.06,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":4.5,"p10":0.5,"p90":8.3},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.1},"p_precip_ge_wet":0.06,"p_cold_and_wet":0.0},{"date":"2027-01-04","t850_min_c":{"mean":3.0,"p10":-1.9,"p90":6.9},"p_t850_le_cold":0.1,"p_t850_le_snow":0.06,"t850_mean_c":{"mean":4.5,"p10":-0.5,"p90":8.0},"precip_mm":{"mean":0.4,"p10":0.0,"p90":0.6},"p_precip_ge_wet":0.1,"p_cold_and_wet":0.0},{"date":"2027-01-05","t850_min_c":{"mean":2.8,"p10":-1.9,"p90":6.9},"p_t850_le_cold":0.06,"p_t850_le_snow":0.03,"t850_mean_c":{"mean":4.6,"p10":0.9,"p90":8.7},"precip_mm":{"mean":0.3,"p10":0.0,"p90":1.1},"p_precip_ge_wet":0.13,"snow":{"members_ge_trace":1,"members_ge_1cm":0,"p_ge_trace":0.03,"mean_cm":0.01,"max_cm":0.4},"p_cold_and_wet":0.03},{"date":"2027-01-06","t850_min_c":{"mean":3.2,"p10":-1.4,"p90":7.4},"p_t850_le_cold":0.1,"p_t850_le_snow":0.06,"t850_mean_c":{"mean":4.6,"p10":-0.5,"p90":8.3},"precip_mm":{"mean":0.6,"p10":0.0,"p90":0.6},"p_precip_ge_wet":0.1,"snow":{"members_ge_trace":1,"members_ge_1cm":0,"p_ge_trace":0.03,"mean_cm":0.01,"max_cm":0.3},"p_cold_and_wet":0.03},{"date":"2027-01-07","t850_min_c":{"mean":3.9,"p10":-1.9,"p90":9.4},"p_t850_le_cold":0.06,"p_t850_le_snow":0.03,"t850_mean_c":{"mean":5.9,"p10":-0.1,"p90":11.4},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.5},"p_precip_ge_wet":0.03,"p_cold_and_wet":0.0},{"date":"2027-01-08","t850_min_c":{"mean":3.3,"p10":-2.9,"p90":8.2},"p_t850_le_cold":0.1,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":5.1,"p10":-1.9,"p90":11.0},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.6},"p_precip_ge_wet":0.06,"p_cold_and_wet":0.0},{"date":"2027-01-09","t850_min_c":{"mean":2.4,"p10":-1.9,"p90":6.6},"p_t850_le_cold":0.06,"p_t850_le_snow":0.03,"t850_mean_c":{"mean":3.9,"p10":-1.2,"p90":8.1},"precip_mm":{"mean":0.9,"p10":0.0,"p90":1.2},"p_precip_ge_wet":0.19,"snow":{"members_ge_trace":1,"members_ge_1cm":0,"p_ge_trace":0.03,"mean_cm":0.01,"max_cm":0.3},"p_cold_and_wet":0.03},{"date":"2027-01-10","t850_min_c":{"mean":2.4,"p10":-1.6,"p90":7.7},"p_t850_le_cold":0.03,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":4.0,"p10":-0.3,"p90":8.7},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.6},"p_precip_ge_wet":0.06,"p_cold_and_wet":0.0}],"snow_total_forecast":{"members_ge_trace":3,"members_ge_1cm":0,"max_cm":0.8}},"ecmwf_ifs025_ensemble":{"members":51,"daily":[{"date":"2026-12-26","t850_min_c":{"mean":12.0,"p10":11.5,"p90":12.4},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":14.1,"p10":13.6,"p90":14.6},"precip_mm":{"mean":0.0,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-27","t850_min_c":{"mean":4.7,"p10":3.7,"p90":5.6},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":8.1,"p10":7.6,"p90":8.7},"precip_mm":{"mean":0.0,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-28","t850_min_c":{"mean":4.9,"p10":3.7,"p90":6.0},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":7.4,"p10":6.3,"p90":8.7},"precip_mm":{"mean":0.0,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-29","t850_min_c":{"mean":5.3,"p10":4.0,"p90":6.8},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":6.9,"p10":5.5,"p90":7.9},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.2},"p_precip_ge_wet":0.0,"p_cold_and_wet":0.0},{"date":"2026-12-30","t850_min_c":{"mean":4.5,"p10":2.7,"p90":6.2},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":6.3,"p10":4.8,"p90":7.3},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.1},"p_precip_ge_wet":0.02,"p_cold_and_wet":0.0},{"date":"2026-12-31","t850_min_c":{"mean":1.0,"p10":-0.2,"p90":2.2},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":2.7,"p10":1.8,"p90":3.6},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.2},"p_precip_ge_wet":0.02,"p_cold_and_wet":0.0},{"date":"2027-01-01","t850_min_c":{"mean":-0.0,"p10":-1.7,"p90":1.7},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":1.3,"p10":-0.6,"p90":3.6},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.2},"p_precip_ge_wet":0.0,"snow":{"members_ge_trace":1,"members_ge_1cm":0,"p_ge_trace":0.02,"mean_cm":0.0,"max_cm":0.1},"p_cold_and_wet":0.0},{"date":"2027-01-02","t850_min_c":{"mean":1.4,"p10":-1.8,"p90":5.8},"p_t850_le_cold":0.02,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":3.6,"p10":0.1,"p90":7.6},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.6},"p_precip_ge_wet":0.06,"p_cold_and_wet":0.0},{"date":"2027-01-03","t850_min_c":{"mean":4.0,"p10":-1.3,"p90":8.2},"p_t850_le_cold":0.02,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":6.0,"p10":1.0,"p90":9.5},"precip_mm":{"mean":0.6,"p10":0.0,"p90":1.2},"p_precip_ge_wet":0.18,"p_cold_and_wet":0.0},{"date":"2027-01-04","t850_min_c":{"mean":3.4,"p10":-1.1,"p90":8.9},"p_t850_le_cold":0.04,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":5.2,"p10":0.5,"p90":10.4},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.4},"p_precip_ge_wet":0.04,"p_cold_and_wet":0.0},{"date":"2027-01-05","t850_min_c":{"mean":3.7,"p10":0.2,"p90":8.3},"p_t850_le_cold":0.02,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":6.0,"p10":2.0,"p90":9.8},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.6},"p_precip_ge_wet":0.06,"p_cold_and_wet":0.0},{"date":"2027-01-06","t850_min_c":{"mean":4.2,"p10":0.2,"p90":9.1},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":6.2,"p10":2.3,"p90":11.2},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.2},"p_precip_ge_wet":0.02,"p_cold_and_wet":0.0},{"date":"2027-01-07","t850_min_c":{"mean":5.4,"p10":0.7,"p90":10.5},"p_t850_le_cold":0.02,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":7.5,"p10":2.2,"p90":12.0},"precip_mm":{"mean":0.1,"p10":0.0,"p90":0.2},"p_precip_ge_wet":0.02,"p_cold_and_wet":0.0},{"date":"2027-01-08","t850_min_c":{"mean":7.2,"p10":1.0,"p90":12.1},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":9.0,"p10":3.1,"p90":13.4},"precip_mm":{"mean":0.2,"p10":0.0,"p90":0.2},"p_precip_ge_wet":0.04,"p_cold_and_wet":0.0},{"date":"2027-01-09","t850_min_c":{"mean":7.9,"p10":3.4,"p90":12.3},"p_t850_le_cold":0.0,"p_t850_le_snow":0.0,"t850_mean_c":{"mean":9.0,"p10":4.2,"p90":12.7},"precip_mm":{"mean":0.8,"p10":0.0,"p90":0.0},"p_precip_ge_wet":0.02,"p_cold_and_wet":0.0},{"date":"2027-01-10","p_t850_le_cold":null,"p_t850_le_snow":null,"p_precip_ge_wet":null}],"snow_total_forecast":{"members_ge_trace":1,"members_ge_1cm":0,"max_cm":0.1}}},"deterministic":{"gfs_seamless":[{"date":"2026-12-26","t850_min_c":10.6,"t850_mean_c":13.6,"precip_mm":0.0},{"date":"2026-12-27","t850_min_c":2.8,"t850_mean_c":6.5,"precip_mm":0.1},{"date":"2026-12-28","t850_min_c":4.3,"t850_mean_c":6.2,"precip_mm":0.0},{"date":"2026-12-29","t850_min_c":2.1,"t850_mean_c":3.9,"precip_mm":0.4},{"date":"2026-12-30","t850_min_c":1.8,"t850_mean_c":4.5,"precip_mm":0.0},{"date":"2026-12-31","t850_min_c":-0.4,"t850_mean_c":1.3,"precip_mm":1.5},{"date":"2027-01-01","t850_min_c":1.1,"t850_mean_c":2.5,"precip_mm":0.0},{"date":"2027-01-02","t850_min_c":3.1,"t850_mean_c":6.6,"precip_mm":0.0},{"date":"2027-01-03","t850_min_c":6.0,"t850_mean_c":7.3,"precip_mm":0.0},{"date":"2027-01-04","t850_min_c":7.6,"t850_mean_c":9.5,"precip_mm":0.0},{"date":"2027-01-05","t850_min_c":8.3,"t850_mean_c":9.3,"precip_mm":0.0},{"date":"2027-01-06","t850_min_c":9.7,"t850_mean_c":11.4,"precip_mm":0.0},{"date":"2027-01-07","t850_min_c":12.4,"t850_mean_c":14.1,"precip_mm":0.0},{"date":"2027-01-08","t850_min_c":12.9,"t850_mean_c":14.3,"precip_mm":0.0},{"date":"2027-01-09","t850_min_c":5.8,"t850_mean_c":9.3,"precip_mm":0.0},{"date":"2027-01-10","t850_min_c":4.8,"t850_mean_c":5.4,"precip_mm":0.0}],"ecmwf_ifs025":[{"date":"2026-12-26","t850_min_c":11.2,"t850_mean_c":14.1,"precip_mm":0.0},{"date":"2026-12-27","t850_min_c":5.7,"t850_mean_c":8.4,"precip_mm":0.0},{"date":"2026-12-28","t850_min_c":5.9,"t850_mean_c":8.3,"precip_mm":0.0},{"date":"2026-12-29","t850_min_c":6.6,"t850_mean_c":7.9,"precip_mm":0.0},{"date":"2026-12-30","t850_min_c":7.4,"t850_mean_c":7.9,"precip_mm":0.0},{"date":"2026-12-31","t850_min_c":2.7,"t850_mean_c":4.3,"precip_mm":0.0},{"date":"2027-01-01","t850_min_c":1.1,"t850_mean_c":1.6,"precip_mm":0.0},{"date":"2027-01-02","t850_min_c":1.0,"t850_mean_c":2.0,"precip_mm":0.2},{"date":"2027-01-03","t850_min_c":3.1,"t850_mean_c":3.7,"precip_mm":0.0},{"date":"2027-01-04","t850_min_c":1.6,"t850_mean_c":2.3,"precip_mm":0.0},{"date":"2027-01-05","t850_min_c":-0.5,"t850_mean_c":1.7,"precip_mm":0.0},{"date":"2027-01-06","t850_min_c":-1.9,"t850_mean_c":-0.8,"precip_mm":0.0},{"date":"2027-01-07","t850_min_c":-0.6,"t850_mean_c":3.4,"precip_mm":0.0},{"date":"2027-01-08","t850_min_c":6.4,"t850_mean_c":9.4,"precip_mm":0.0},{"date":"2027-01-09","t850_min_c":9.8,"t850_mean_c":11.8,"precip_mm":0.2},{"date":"2027-01-10","t850_min_c":9.4,"t850_mean_c":9.4,"precip_mm":0.0}]},"assessment":{"level":"none","reasons":[]}}},"overall_level":"none"}
```

### synoptic.json (ECMWF run 2026-12-26 00Z)
Source: https://francescnavarro.com/weather/synoptic.json

```json
{"source":"ECMWF IFS 0.25° open data (CC BY 4.0)","run":"2026-12-26 00Z","bbox":{"north":72,"south":25,"west":-40,"east":40},"boxes":{"scandinavia":[55,72,5,40],"western_med":[35,45,-10,15],"iberia_catalonia":[38,44,-5,5],"north_atlantic":[40,65,-40,-10]},"notes":"scandi_block_index_gpm = max Z500 over Scandinavia minus mean Z500 at 45-52N, 0-40E; positive and large (> ~150 gpm) suggests a ridge/block. Maps in maps/ (overview.png first).","steps":[{"step_h":0,"valid_utc":"2026-12-26T00","bcn":{"z500_gpm":5863.0,"t850_c":15.0,"t500_c":-14.6,"mslp_hpa":1025.3},"mslp_min_domain":{"value":975.6,"lat":60.75,"lon":-24.25},"mslp_min_western_med":{"value":1014.9,"lat":35.5,"lon":15.0},"z500_min_western_med":{"value":5499.6,"lat":40.75,"lon":15.0},"z500_max_scandinavia":{"value":5741.6,"lat":55.0,"lon":9.0},"z500_mean_north_atlantic":5433.0,"t850_min_iberia_catalonia":{"value":8.5,"lat":38.0,"lon":4.75},"scandi_block_index_gpm":64.0},{"step_h":24,"valid_utc":"2026-12-27T00","bcn":{"z500_gpm":5831.0,"t850_c":12.0,"t500_c":-15.1,"mslp_hpa":1028.3},"mslp_min_domain":{"value":964.9,"lat":63.0,"lon":-37.0},"mslp_min_western_med":{"value":1019.7,"lat":44.25,"lon":7.25},"z500_min_western_med":{"value":5613.1,"lat":35.5,"lon":15.0},"z500_max_scandinavia":{"value":5648.6,"lat":55.0,"lon":24.25},"z500_mean_north_atlantic":5619.0,"t850_min_iberia_catalonia":{"value":2.7,"lat":43.25,"lon":-1.5},"scandi_block_index_gpm":21.0},{"step_h":48,"valid_utc":"2026-12-28T00","bcn":{"z500_gpm":5775.0,"t850_c":5.5,"t500_c":-11.3,"mslp_hpa":1024.7},"mslp_min_domain":{"value":964.8,"lat":71.25,"lon":16.75},"mslp_min_western_med":{"value":1011.1,"lat":40.0,"lon":11.0},"z500_min_western_med":{"value":5550.9,"lat":45.0,"lon":15.0},"z500_max_scandinavia":{"value":5551.9,"lat":56.5,"lon":40.0},"z500_mean_north_atlantic":5575.0,"t850_min_iberia_catalonia":{"value":1.3,"lat":40.25,"lon":-1.25},"scandi_block_index_gpm":2.0},{"step_h":72,"valid_utc":"2026-12-29T00","bcn":{"z500_gpm":5796.0,"t850_c":10.4,"t500_c":-11.3,"mslp_hpa":1025.1},"mslp_min_domain":{"value":968.3,"lat":72.0,"lon":25.75},"mslp_min_western_med":{"value":1017.3,"lat":44.5,"lon":7.0},"z500_min_western_med":{"value":5624.8,"lat":45.0,"lon":15.0},"z500_max_scandinavia":{"value":5424.3,"lat":55.0,"lon":5.0},"z500_mean_north_atlantic":5497.0,"t850_min_iberia_catalonia":{"value":0.6,"lat":43.75,"lon":2.25},"scandi_block_index_gpm":-78.0},{"step_h":96,"valid_utc":"2026-12-30T00","bcn":{"z500_gpm":5758.0,"t850_c":7.7,"t500_c":-12.7,"mslp_hpa":1023.0},"mslp_min_domain":{"value":976.4,"lat":57.0,"lon":-16.5},"mslp_min_western_med":{"value":1016.8,"lat":44.5,"lon":7.0},"z500_min_western_med":{"value":5645.1,"lat":45.0,"lon":15.0},"z500_max_scandinavia":{"value":5373.6,"lat":55.0,"lon":40.0},"z500_mean_north_atlantic":5444.0,"t850_min_iberia_catalonia":{"value":5.5,"lat":44.0,"lon":0.75},"scandi_block_index_gpm":-120.0},{"step_h":120,"valid_utc":"2026-12-31T00","bcn":{"z500_gpm":5632.0,"t850_c":6.9,"t500_c":-14.7,"mslp_hpa":1012.6},"mslp_min_domain":{"value":979.8,"lat":61.0,"lon":-2.5},"mslp_min_western_med":{"value":1008.6,"lat":44.25,"lon":7.75},"z500_min_western_med":{"value":5422.5,"lat":45.0,"lon":-3.25},"z500_max_scandinavia":{"value":5399.0,"lat":55.0,"lon":28.25},"z500_mean_north_atlantic":5514.0,"t850_min_iberia_catalonia":{"value":-0.8,"lat":43.75,"lon":-5.0},"scandi_block_index_gpm":-57.0},{"step_h":144,"valid_utc":"2027-01-01T00","bcn":{"z500_gpm":5483.0,"t850_c":2.2,"t500_c":-25.3,"mslp_hpa":1014.3},"mslp_min_domain":{"value":984.1,"lat":56.0,"lon":7.75},"mslp_min_western_med":{"value":1004.1,"lat":44.25,"lon":7.5},"z500_min_western_med":{"value":5373.9,"lat":45.0,"lon":2.75},"z500_max_scandinavia":{"value":5491.4,"lat":55.0,"lon":40.0},"z500_mean_north_atlantic":5517.0,"t850_min_iberia_catalonia":{"value":-3.3,"lat":43.5,"lon":2.5},"scandi_block_index_gpm":73.0},{"step_h":168,"valid_utc":"2027-01-02T00","bcn":{"z500_gpm":5578.0,"t850_c":1.2,"t500_c":-22.4,"mslp_hpa":1019.0},"mslp_min_domain":{"value":972.3,"lat":55.75,"lon":-19.5},"mslp_min_western_med":{"value":1007.1,"lat":42.5,"lon":15.0},"z500_min_western_med":{"value":5366.0,"lat":44.5,"lon":11.75},"z500_max_scandinavia":{"value":5524.5,"lat":55.0,"lon":40.0},"z500_mean_north_atlantic":5435.0,"t850_min_iberia_catalonia":{"value":-3.0,"lat":44.0,"lon":3.25},"scandi_block_index_gpm":71.0},{"step_h":192,"valid_utc":"2027-01-03T00","bcn":{"z500_gpm":5547.0,"t850_c":4.5,"t500_c":-18.3,"mslp_hpa":1006.1},"mslp_min_domain":{"value":974.9,"lat":52.0,"lon":0.5},"mslp_min_western_med":{"value":997.0,"lat":45.0,"lon":-1.75},"z500_min_western_med":{"value":5375.0,"lat":45.0,"lon":-3.0},"z500_max_scandinavia":{"value":5558.0,"lat":55.0,"lon":40.0},"z500_mean_north_atlantic":5485.0,"t850_min_iberia_catalonia":{"value":1.0,"lat":42.25,"lon":1.25},"scandi_block_index_gpm":105.0},{"step_h":216,"valid_utc":"2027-01-04T00","bcn":{"z500_gpm":5455.0,"t850_c":3.7,"t500_c":-24.9,"mslp_hpa":1005.8},"mslp_min_domain":{"value":990.4,"lat":52.75,"lon":3.0},"mslp_min_western_med":{"value":995.7,"lat":44.25,"lon":14.0},"z500_min_western_med":{"value":5351.3,"lat":45.0,"lon":6.5},"z500_max_scandinavia":{"value":5604.8,"lat":55.0,"lon":40.0},"z500_mean_north_atlantic":5510.0,"t850_min_iberia_catalonia":{"value":-2.5,"lat":40.75,"lon":-4.0},"scandi_block_index_gpm":151.0},{"step_h":240,"valid_utc":"2027-01-05T00","bcn":{"z500_gpm":5442.0,"t850_c":1.9,"t500_c":-25.5,"mslp_hpa":1003.6},"mslp_min_domain":{"value":987.9,"lat":52.75,"lon":-40.0},"mslp_min_western_med":{"value":997.8,"lat":43.25,"lon":8.5},"z500_min_western_med":{"value":5350.0,"lat":45.0,"lon":9.25},"z500_max_scandinavia":{"value":5521.0,"lat":55.0,"lon":40.0},"z500_mean_north_atlantic":5584.0,"t850_min_iberia_catalonia":{"value":-1.9,"lat":43.75,"lon":4.0},"scandi_block_index_gpm":74.0}]}
```

### Full URLs
- Maps overview (6 panels): https://francescnavarro.com/weather/maps/overview.png
- Map +0 h: https://francescnavarro.com/weather/maps/step_000.png
- Map +24 h: https://francescnavarro.com/weather/maps/step_024.png
- Map +48 h: https://francescnavarro.com/weather/maps/step_048.png
- Map +72 h: https://francescnavarro.com/weather/maps/step_072.png
- Map +96 h: https://francescnavarro.com/weather/maps/step_096.png
- Map +120 h: https://francescnavarro.com/weather/maps/step_120.png
- Map +144 h: https://francescnavarro.com/weather/maps/step_144.png
- Map +168 h: https://francescnavarro.com/weather/maps/step_168.png
- Map +192 h: https://francescnavarro.com/weather/maps/step_192.png
- Map +216 h: https://francescnavarro.com/weather/maps/step_216.png
- Map +240 h: https://francescnavarro.com/weather/maps/step_240.png
- Archive index: https://francescnavarro.com/weather/archive/index.json

Previous runs of latest.json (newest first; 27 kept, last 12 shown):
- https://francescnavarro.com/weather/archive/2026-12-26T0900Z.json
- https://francescnavarro.com/weather/archive/2026-12-26T0031Z.json
- https://francescnavarro.com/weather/archive/2026-12-25T2020Z.json
- https://francescnavarro.com/weather/archive/2026-12-25T0928Z.json
- https://francescnavarro.com/weather/archive/2026-12-25T0039Z.json
- https://francescnavarro.com/weather/archive/2026-12-24T2022Z.json
- https://francescnavarro.com/weather/archive/2026-12-24T1406Z.json
- https://francescnavarro.com/weather/archive/2026-12-24T0917Z.json
- https://francescnavarro.com/weather/archive/2026-12-24T0045Z.json
- https://francescnavarro.com/weather/archive/2026-12-23T2019Z.json
- https://francescnavarro.com/weather/archive/2026-12-23T0903Z.json
- https://francescnavarro.com/weather/archive/2026-12-23T0043Z.json
