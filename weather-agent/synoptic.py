#!/usr/bin/env python3
"""Download ECMWF open data (IFS 0.25°, GRIB2), crop the North Atlantic /
Europe / Mediterranean box, and produce:

  out/synoptic.json        key features per step (lows, troughs, blocking proxy,
                           T850/Z500 over Barcelona), small enough for an LLM
  out/synoptic_grid.json   optional coarse grid of Z500, T850, MSLP (config write_grid)
  out/maps/overview.png    6-panel Z500 + T850 contact sheet
  out/maps/step_XXX.png    one map per step (Z500 + T850 + MSLP)

Usage:
    python synoptic.py --config config.json --outdir out
Requires: requirements-synoptic.txt
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile

import numpy as np
import xarray as xr
from ecmwf.opendata import Client

BCN = (41.39, 2.17)
# Named boxes (lat_s, lat_n, lon_w, lon_e) for simple, explainable diagnostics.
BOXES = {
    "scandinavia": (55, 72, 5, 40),
    "western_med": (35, 45, -10, 15),
    "iberia_catalonia": (38, 44, -5, 5),
    "north_atlantic": (40, 65, -40, -10),
}


def norm_lon(ds: xr.Dataset) -> xr.Dataset:
    lon = ds["longitude"]
    if float(lon.max()) > 180:
        ds = ds.assign_coords(longitude=(((lon + 180) % 360) - 180))
    return ds.sortby("longitude").sortby("latitude")


def crop(ds: xr.Dataset, bb: dict) -> xr.Dataset:
    return ds.sel(latitude=slice(bb["south"], bb["north"]), longitude=slice(bb["west"], bb["east"]))


def argext(da: xr.DataArray, fn) -> dict:
    idx = np.unravel_index(int(fn(da.values)), da.shape)
    return {
        "value": round(float(da.values[idx]), 1),
        "lat": round(float(da["latitude"].values[idx[0]]), 2),
        "lon": round(float(da["longitude"].values[idx[1]]), 2),
    }


def box(da: xr.DataArray, b) -> xr.DataArray:
    s, n, w, e = b
    return da.sel(latitude=slice(s, n), longitude=slice(w, e))


def client() -> Client:
    return Client(source="ecmwf", model="ifs", resol="0p25")


def latest_run(steps: list[int]):
    """Latest run that has the longest step we want. 06Z/18Z stop at +144 h, so
    asking for +240 h makes this pick the newest 00Z/12Z run."""
    return client().latest(type="fc", step=max(steps), param="gh", levelist=500)


def download(steps: list[int], workdir: str, run_dt):
    c = client()
    pl = os.path.join(workdir, "pl.grib2")
    sfc = os.path.join(workdir, "sfc.grib2")
    c.retrieve(date=run_dt, type="fc", step=steps, param=["gh", "t"], levelist=[500, 850], target=pl)
    c.retrieve(date=run_dt, type="fc", step=steps, param=["msl"], target=sfc)
    return pl, sfc


def load(pl: str, sfc: str, bb: dict) -> xr.Dataset:
    dpl = xr.open_dataset(pl, engine="cfgrib", backend_kwargs={"indexpath": ""})
    dsf = xr.open_dataset(sfc, engine="cfgrib", backend_kwargs={"indexpath": ""})
    dpl, dsf = norm_lon(dpl), norm_lon(dsf)
    lvl = lambda v, p: dpl[v].sel(isobaricInhPa=p).drop_vars("isobaricInhPa")
    keep = {"step", "latitude", "longitude", "valid_time", "time"}
    clean = lambda da: da.drop_vars([c for c in da.coords if c not in keep])
    out = xr.Dataset(
        {
            "z500": clean(lvl("gh", 500)),
            "t850": clean(lvl("t", 850) - 273.15),
            "t500": clean(lvl("t", 500) - 273.15),
            "mslp": clean(dsf["msl"] / 100.0),
        }
    )
    if "step" not in out.dims:
        out = out.expand_dims("step")
    return crop(out, bb)


def step_hours(ds: xr.Dataset) -> list[int]:
    return [int(s / np.timedelta64(1, "h")) for s in ds["step"].values]


def features(ds: xr.Dataset) -> list[dict]:
    rows = []
    for i, h in enumerate(step_hours(ds)):
        d = ds.isel(step=i)
        bcn = d.sel(latitude=BCN[0], longitude=BCN[1], method="nearest")
        row = {
            "step_h": h,
            "valid_utc": str(np.datetime_as_string(d["valid_time"].values, unit="h")) if "valid_time" in d else None,
            "bcn": {
                "z500_gpm": round(float(bcn["z500"]), 0),
                "t850_c": round(float(bcn["t850"]), 1),
                "t500_c": round(float(bcn["t500"]), 1),
                "mslp_hpa": round(float(bcn["mslp"]), 1),
            },
            "mslp_min_domain": argext(d["mslp"], np.argmin),
            "mslp_min_western_med": argext(box(d["mslp"], BOXES["western_med"]), np.argmin),
            "z500_min_western_med": argext(box(d["z500"], BOXES["western_med"]), np.argmin),
            "z500_max_scandinavia": argext(box(d["z500"], BOXES["scandinavia"]), np.argmax),
            "z500_mean_north_atlantic": round(float(box(d["z500"], BOXES["north_atlantic"]).mean()), 0),
            "t850_min_iberia_catalonia": argext(box(d["t850"], BOXES["iberia_catalonia"]), np.argmin),
        }
        # Crude blocking proxy: high heights over Scandinavia vs the latitude band south of it.
        scand = float(box(d["z500"], BOXES["scandinavia"]).max())
        south = float(box(d["z500"], (45, 52, 0, 40)).mean())
        row["scandi_block_index_gpm"] = round(scand - south, 0)
        rows.append(row)
    return rows


def coarse_grid(ds: xr.Dataset, deg: float) -> dict:
    lats = np.arange(np.ceil(float(ds.latitude.min()) / deg) * deg, float(ds.latitude.max()) + 1e-6, deg)
    lons = np.arange(np.ceil(float(ds.longitude.min()) / deg) * deg, float(ds.longitude.max()) + 1e-6, deg)
    g = ds.sel(latitude=lats, longitude=lons, method="nearest")
    out = {"lat": lats.round(2).tolist(), "lon": lons.round(2).tolist(), "steps_h": step_hours(ds), "fields": {}}
    for v, nd in (("z500", 0), ("t850", 1), ("mslp", 1)):
        out["fields"][v] = np.round(g[v].values, nd).tolist()  # [step][lat][lon]
    return out


def plot(ds: xr.Dataset, outdir: str, run: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    try:
        import cartopy.crs as ccrs
        import cartopy.feature as cfeature

        proj = ccrs.PlateCarree()
    except Exception:  # cartopy optional: plain lat/lon axes without coastlines
        ccrs = None

    os.makedirs(os.path.join(outdir, "maps"), exist_ok=True)
    lon, lat = ds.longitude.values, ds.latitude.values
    levels_t = np.arange(-30, 26, 2)
    hours = step_hours(ds)

    def draw(ax, i, small=False):
        d = ds.isel(step=i)
        kw = {"transform": proj} if ccrs else {}
        cf = ax.contourf(lon, lat, d["t850"], levels=levels_t, cmap="RdBu_r", extend="both", **kw)
        cz = ax.contour(lon, lat, d["z500"], levels=np.arange(4800, 6000, 60), colors="k", linewidths=0.8, **kw)
        ax.clabel(cz, fmt="%d", fontsize=5 if small else 7)
        if not small:
            cm = ax.contour(lon, lat, d["mslp"], levels=np.arange(950, 1060, 4), colors="w", linewidths=0.6, **kw)
            ax.clabel(cm, fmt="%d", fontsize=6)
        ax.plot(BCN[1], BCN[0], "y*", ms=8 if not small else 6, **kw)
        if ccrs:
            ax.coastlines(linewidth=0.5)
            ax.add_feature(cfeature.BORDERS, linewidth=0.3)
        else:
            ax.set_xlabel("lon"); ax.set_ylabel("lat"); ax.grid(alpha=0.3)
        ax.set_title(f"+{hours[i]}h  Z500 (black) T850 (colour){'' if small else ' MSLP (white)'}", fontsize=7 if small else 9)
        return cf

    sub = {"projection": proj} if ccrs else {}
    for i, h in enumerate(hours):
        fig, ax = plt.subplots(figsize=(10, 6.5), subplot_kw=sub)
        cf = draw(ax, i)
        fig.colorbar(cf, ax=ax, shrink=0.7, label="T850 °C")
        fig.suptitle(f"ECMWF IFS 0.25° open data, run {run}", fontsize=9)
        fig.savefig(os.path.join(outdir, "maps", f"step_{h:03d}.png"), dpi=110, bbox_inches="tight")
        plt.close(fig)

    pick = [i for i, h in enumerate(hours) if h in (0, 48, 96, 144, 192, 240)][:6] or list(range(min(6, len(hours))))
    fig, axes = plt.subplots(2, 3, figsize=(16, 6.4), subplot_kw=sub, layout="constrained")
    cf = None
    for ax, i in zip(np.ravel(axes), pick):
        cf = draw(ax, i, small=True)
    for ax in np.ravel(axes)[len(pick):]:
        ax.set_visible(False)
    fig.colorbar(cf, ax=axes, shrink=0.8, pad=0.01, label="T850 °C")
    fig.suptitle(f"ECMWF IFS 0.25° open data, run {run} — Z500 + T850", fontsize=11)
    fig.savefig(os.path.join(outdir, "maps", "overview.png"), dpi=100, bbox_inches="tight")
    plt.close(fig)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default="config.json")
    ap.add_argument("--outdir", default="out")
    ap.add_argument("--no-maps", action="store_true")
    ap.add_argument("--previous", help="existing synoptic.json; skip if its run is already the latest")
    args = ap.parse_args()
    with open(args.config) as f:
        cfg = json.load(f)["synoptic"]
    os.makedirs(args.outdir, exist_ok=True)

    run_dt = latest_run(cfg["steps_hours"])
    run = run_dt.strftime("%Y-%m-%d %HZ")
    if args.previous and os.path.exists(args.previous):
        with open(args.previous) as f:
            if json.load(f).get("run") == run:
                print(f"synoptic: run {run} already processed, skipping")
                return 0
    with tempfile.TemporaryDirectory() as tmp:
        pl, sfc = download(cfg["steps_hours"], tmp, run_dt)
        ds = load(pl, sfc, cfg["bbox"]).load()

    summary = {
        "source": "ECMWF IFS 0.25° open data (CC BY 4.0)",
        "run": run,
        "bbox": cfg["bbox"],
        "boxes": BOXES,
        "notes": "scandi_block_index_gpm = max Z500 over Scandinavia minus mean Z500 at 45-52N, 0-40E; "
        "positive and large (> ~150 gpm) suggests a ridge/block. Maps in maps/ (overview.png first).",
        "steps": features(ds),
    }
    with open(os.path.join(args.outdir, "synoptic.json"), "w") as f:
        json.dump(summary, f, separators=(",", ":"))
    if cfg.get("write_grid"):  # off by default: ~100 KB the agent rarely needs
        with open(os.path.join(args.outdir, "synoptic_grid.json"), "w") as f:
            json.dump(coarse_grid(ds, cfg.get("grid_downsample_deg", 2.5)), f, separators=(",", ":"))
    if not args.no_maps:
        plot(ds, args.outdir, run)
    print(f"synoptic done for run {run}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
