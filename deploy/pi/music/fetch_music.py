#!/usr/bin/env python3
"""Download the free (CC BY / CC0) WeatherStar tracks listed in music-manifest.json.

usage: python3 fetch_music.py --dest <WEATHERSTAR_DIR> [--dry-run] [--only broadcast-normal,broadcast-holiday,lan-shared,deprecated]

Files are saved under the original Pi file names so playlist-normal.txt / playlist-holiday.txt keep working:
  broadcast-normal  -> <dest>/stream-test/music/normal/
  broadcast-holiday -> <dest>/stream-test/music/holiday/
  lan-shared        -> <dest>/music/shared/
  deprecated        -> <dest>/music/deprecated/
Licensed/commercial, Suno-restricted and custom tracks are never downloaded (see MUSIC-MANIFEST.md).
Landing-page-only sources (OpenGameArt) are listed for manual download. Remember the CC BY credit lines in ATTRIBUTION.txt.
"""
import argparse, json, os, re, sys, urllib.request

DIRS = {"broadcast-normal": "stream-test/music/normal", "broadcast-holiday": "stream-test/music/holiday",
        "lan-shared": "music/shared", "deprecated": "music/deprecated"}

def direct_url(u):
    m = re.match(r"https://github\.com/([^/]+)/([^/]+)/blob/([0-9a-f]{40})/(.+)$", u)
    if m: return "https://raw.githubusercontent.com/%s/%s/%s/%s" % m.groups()
    if u.startswith("https://incompetech.com/") or u.startswith("https://audionautix.com/"): return u
    return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dest", required=True); ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--only", default=",".join(DIRS))
    a = ap.parse_args(); only = set(a.only.split(","))
    here = os.path.dirname(os.path.abspath(__file__))
    data = json.load(open(os.path.join(here, "music-manifest.json")))
    manual, done, fail = [], 0, 0
    for t in data["tracks"]:
        if t["category"] not in ("cc_by", "cc0"): continue
        url = direct_url(t["source_url"])
        for loc in t["pi_locations"]:
            if loc not in DIRS or loc not in only: continue
            for fn in t["pi_files"]:
                dst = os.path.join(a.dest, DIRS[loc], fn)
                if url is None: manual.append((t["track"], t["source_url"], dst)); continue
                if os.path.exists(dst): continue
                print(("would fetch " if a.dry_run else "fetching ") + url + " -> " + dst)
                if a.dry_run: continue
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "ws4kp-recon-fetch/1.0"})
                    with urllib.request.urlopen(req, timeout=120) as r, open(dst + ".part", "wb") as f: f.write(r.read())
                    os.replace(dst + ".part", dst); done += 1
                except Exception as e:
                    print("  FAILED: %s" % e, file=sys.stderr); fail += 1
    print("\nfetched %d, failed %d" % (done, fail))
    if manual:
        print("\nMANUAL downloads (landing pages; save to the path shown):")
        for tr, u, d in sorted(set(manual)): print("  %s: %s -> %s" % (tr, u, d))

if __name__ == "__main__": main()
