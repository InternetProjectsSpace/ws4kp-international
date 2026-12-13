#!/bin/bash
# 2026-12-13-720up: render+capture stay 1280x720; encoder ffmpeg upscales to 1920x1080 (-vf format=yuv420p,scale=1920:1080:flags=bilinear), h264_v4l2m2m -b:v 4500k -qmin 1 -g 30. Plain 720p original: stream.sh.bak-20261213-1080p
# 2026-12-13brb: BRB slate (brb-overlay.sh) shown on :99 during Chromium warm-up; refresh-chromium.sh + daily 04:00 ART timer restart ONLY Chromium. Backup: stream.sh.bak-20261213brb
# 2026-12-13-720p: capture raised 854x480 -> 1280x720 (Xvfb, Chromium window, x11grab), default VBITRATE 4500k. Backup: stream.sh.bak-20261213-720p
# 2026-12-13-qmin: -qmax 4 -> -qmin 1 (qmax 4 burst to 11-13 Mbps on scrolling screens). Keeps -b:v 4500k, -g 30, WARM 35.
# Lean 480p/30fps widescreen WeatherStar (Buenos Aires) stream: ONE hardware encode -> YouTube RTMP (or dry-run) AND a live LAN HLS mirror ("twofer").
# 2026-12-11es: Spanish source :8096 tested; reverted to English :8093 because ES capture ran ~4 fps (EN 30 fps). Swap the port on line 14 back once fixed.
# 2026-12-11twofer: Stage 1 = x11grab + playlist audio -> h264_v4l2m2m + aac -> MPEG-TS pipe (SPS/PPS re-inserted every keyframe via dump_extra).
#                   Stage 2 = `-c copy` tee: FLV/RTMP slave (aac_adtstoasc) + HLS slave in /tmp/ws4kp-hls (no second encode, no second browser).
# 2026-12-11rtmp: stage-2 RTMP slave now goes through the FIFO muxer (queue + drop on overflow + auto-reconnect), so a slow/stalled RTMP upload
#   can no longer back-pressure the MPEG-TS pipe and freeze the encoder (which caused 10 s timestamp jumps and Broken pipe). FIFO_PKTS=queue length in packets.
# Output target (never store a real key in a file in this repo):
#   STREAM_URL=rtmp://a.rtmp.youtube.com/live2/<key>   full RTMP URL, or
#   STREAM_KEY=<key>                                    appended to rtmp://a.rtmp.youtube.com/live2/ , or
#   STREAM_KEY_FILE=/path/to/file (first line = key; keep it chmod 600 outside any backed-up folder)
#   FLV_FILE=/path/x.flv                                write the FLV branch to a file (testing)
#   (none of the above)                                 DRY RUN: FLV branch -> /dev/null, LAN preview still live
# LAN_PREVIEW=${LAN_PREVIEW:-1} (set 0 to disable the mirror), HLS_PORT=${HLS_PORT:-8098}, FPS=${FPS:-30}
# Usage: stream.sh run (foreground, systemd) | start | stop | frame [png] | playlist [YYYY-MM-DD]
# 2026-12-12-247: RTMP now pushed by a separate self-reconnecting ffmpeg fed over local UDP (YouTube stalls can't kill the stream);
#   audio playlist loops forever (-stream_loop -1) through aresample=44100 (no 48k/44.1k track-change timestamp jumps).
D=${DISP:-:99}; URL='http://127.0.0.1:8096/index.html?settings-kiosk-checkbox=true&settings-wide-checkbox=true&settings-hideWebamp-checkbox=true&settings-scanLines-checkbox=false&settings-speed-select=1.5&latLonQuery=Buenos%20Aires%2C%20ARG&latLon=%7B%22lat%22%3A-34.6131%2C%22lon%22%3A-58.3772%7D'
W=/tmp/stream-test; mkdir -p $W
LAN_PREVIEW=${LAN_PREVIEW:-1}; HLS_PORT=${HLS_PORT:-8098}; HLS_DIR=/tmp/ws4kp-hls; LAN_IP=${LAN_IP:-<PI_LAN_IP>}
HERE="$(cd "$(dirname "$0")" && pwd)"
# 2026-12-11ccby: season-aware playlist of CC BY 4.0 tracks (the 4 Suno non-commercial bundled tracks were dropped).
#   Nov 26 - Dec 31 (inclusive, Pi local time America/Argentina/Buenos_Aires): playlist-holiday.txt (13 Holiday Travel Forecast tracks)
#   Jan 1 - Nov 25:                                                          playlist-normal.txt  (13 Latest Observations + 3 Kevin MacLeod "Local Forecast")
# playlist.txt is rewritten to the active season's list whenever a playlist is chosen.
# Usage: stream.sh start | stop | frame [png] | playlist [YYYY-MM-DD]   (playlist = show/refresh the choice only, no stream)
#        STREAM_DATE=YYYY-MM-DD overrides "today" (testing).
select_playlist() {
  local d md
  d=${1:-${STREAM_DATE:-}}
  if [ -n "$d" ]; then md=$(date -d "$d" +%m%d 2>/dev/null) || { echo "bad date: $d"; return 1; }
  else d=$(date +%F); md=$(date +%m%d); fi
  if [ "$md" -ge 1126 ] && [ "$md" -le 1231 ]; then SEASON=holiday; PLAYLIST="$HERE/playlist-holiday.txt"
  else SEASON=normal; PLAYLIST="$HERE/playlist-normal.txt"; fi
  [ -s "$PLAYLIST" ] || { echo "missing $PLAYLIST"; return 1; }
  if ! cmp -s "$PLAYLIST" "$HERE/playlist.txt"; then cp "$PLAYLIST" "$HERE/playlist.txt.tmp" && mv "$HERE/playlist.txt.tmp" "$HERE/playlist.txt"; fi
  echo "$d: $SEASON playlist ($(grep -c . "$PLAYLIST") tracks) -> $(basename "$PLAYLIST")"
}
# 2026-12-11twofer: random playlist for THIS (YouTube/BA) stream only. playlist.txt (used by hls-preview/LAN TV) is NOT changed.
#   Holiday season (Nov 26 - Dec 31): H,N,H,N,... = 1 random holiday track then 1 random all-year (normal/standard) track, repeating.
#   (2026-12-11hn11: changed from 2 holiday / 1 normal.)
#   Jan 1 - Nov 25: 100% shuffled normal tracks. Each pool is shuffled fresh on every start; when a pool wraps around it is
#   re-shuffled so the same track never plays back-to-back across the boundary. PLAYLIST_LEN entries (default 300, ~15h) per start.
# 2026-12-11csprng/gap15: picks come from random.SystemRandom (OS CSPRNG <- Pi hardware RNG); a track is never replayed within
#   15 playlist positions (holiday mode; normal-only mode: min(15, len(normal)-3)) incl. the wrap from the last entry back to #1.
gen_mix() {  # gen_mix <outfile>  (needs SEASON from select_playlist)
  python3 - "$HERE/playlist-holiday.txt" "$HERE/playlist-normal.txt" "$SEASON" "${PLAYLIST_LEN:-300}" "$1" <<'PYEOF'
import random, sys, os
hol, nor, season, n, out = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5]
rd = lambda p: [l.rstrip("\n") for l in open(p) if l.startswith("file ")]
# 2026-12-11csprng: every pick uses random.SystemRandom() = os.urandom() = Linux kernel CSPRNG,
# which the Pi 4's hardware RNG (iproc-rng200) feeds.
rng = random.SystemRandom()
# 2026-12-11gap15: a track is never replayed within GAP playlist positions of its previous play
# (positions counted over the whole interleaved list), across the whole list AND across the wrap
# from the last entry back to entry #1 (constructive: the last GAP slots also avoid the tracks
# at the start of the list that would be within GAP positions going round).
#   Holiday mode (H,N,H,N...): GAP = 15.  Normal-only mode: GAP = min(15, max(1, len(normal) - 3)).
# Each pool is drawn from a shuffled "bag" (every track once per cycle before any repeats); among the
# bag's tracks that satisfy the gap, those played longest ago are preferred, so cycles stay even.
norl = rd(nor); holl = rd(hol)
GAP = 15 if season == "holiday" else min(15, max(1, len(norl) - 3))
class Pool:
    def __init__(s, items): s.items = items[:]; s.bag = []; s.last = {}
    def pick(s, slot, lines):
        if not s.bag: s.bag = s.items[:]
        recent = set(lines[max(0, slot - GAP + 1):slot])
        wrap = set(lines[:max(0, GAP - (n - slot))])          # going round from the end back to the start
        ok = [t for t in s.bag if t not in recent and t not in wrap]
        if not ok:   # bag exhausted among allowed tracks: refill the bag (still only gap-respecting tracks)
            s.bag = s.items[:]; ok = [t for t in s.bag if t not in recent and t not in wrap]
        if not ok:   # safety net: no track satisfies the gap here -> take the one played longest ago
            ok = s.items[:]; sys.stderr.write("gap relaxed at slot %d\n" % slot)
        oldest = min(s.last.get(t, -1) for t in ok)
        t = rng.choice([x for x in ok if s.last.get(x, -1) == oldest])
        s.bag.remove(t); s.last[t] = slot
        return t
N = Pool(norl); H = Pool(holl) if season == "holiday" else None
lines = []
for slot in range(n):
    if H and slot % 2 == 0: lines.append(H.pick(slot, lines))   # 2026-12-11hn11: 1 Holiday / 1 Standard, repeat
    else: lines.append(N.pick(slot, lines))
def circ_min_gap(L):
    pos = {}
    for i, t in enumerate(L): pos.setdefault(t, []).append(i)
    best = None
    for ps in pos.values():
        if len(ps) < 2: continue
        g = min([b - a for a, b in zip(ps, ps[1:])] + [ps[0] + len(L) - ps[-1]])
        best = g if best is None else min(best, g)
    return best
mg = circ_min_gap(lines)
open(out + ".tmp", "w").write("\n".join(lines) + "\n")
os.replace(out + ".tmp", out)
print("min no-repeat gap (incl. wrap %d -> 1): %s positions; required %d" % (len(lines), mg, GAP))
if mg is not None and mg < GAP: sys.exit("WARNING: gap not satisfied")
PYEOF
}
MUSIC=<WEATHERSTAR_DIR>/music/shared
cleanup() {  # stop everything this script started (also used on failed start)
  "$HERE/brb-overlay.sh" stop >/dev/null 2>&1
  if [ -f $W/pgid ]; then kill -TERM -- -$(cat $W/pgid) 2>/dev/null; fi
  [ -f $W/push.pid ] && pkill -P $(cat $W/push.pid) 2>/dev/null
  pkill -u <USER> -f -- "-progress $W/rtmpprog.txt" 2>/dev/null
  for n in audio push ffmpeg chrome xvfb http; do [ -f $W/$n.pid ] && kill $(cat $W/$n.pid) 2>/dev/null; done
  sleep 2; pkill -u <USER> -f "chrome-profile" 2>/dev/null
  if [ -f $W/pgid ]; then kill -KILL -- -$(cat $W/pgid) 2>/dev/null; fi
  sleep 1
  rm -rf $W/chrome-profile $W/*.pid $W/pgid
  rm -f $HLS_DIR/*.ts $HLS_DIR/*.m3u8
}
case "$1" in
start)
  # 2026-12-12-247: background launcher kept for manual use; it just runs "run" detached. Under systemd use the user service instead.
  if systemctl --user is-active -q weatherstar-youtube 2>/dev/null; then echo "weatherstar-youtube service is running: use systemctl --user restart weatherstar-youtube"; exit 1; fi
  "$0" stop >/dev/null 2>&1
  export STREAM_URL STREAM_KEY STREAM_KEY_FILE FLV_FILE LAN_PREVIEW HLS_PORT FPS
  setsid nohup "$0" run </dev/null >$W/run.log 2>&1 &
  echo $! >$W/pgid
  sleep $(( ${WARM:-35} + 6 )); head -8 $W/run.log;;
run)
  # 2026-12-12-247: FOREGROUND mode (what systemd runs). Exits only if the encoder pipeline dies -> systemd restarts it.
  trap 'trap - TERM INT EXIT; kill $(jobs -p) 2>/dev/null; [ -n "$PUSH_PID" ] && pkill -P $PUSH_PID 2>/dev/null; cleanup >/dev/null 2>&1' TERM INT EXIT
  [ "$LAN_PREVIEW" = 1 ] && [ -x "$HERE/../hls-preview/stop_preview.sh" ] && "$HERE/../hls-preview/stop_preview.sh" >/dev/null 2>&1
  pkill -u <USER> -f "chrome-profile" 2>/dev/null; pkill -u <USER> -f "Xvfb $D " 2>/dev/null; sleep 1
  select_playlist || exit 1
  gen_mix $W/playlist.txt || exit 1
  echo "playlist order (first 9): $(head -9 $W/playlist.txt | sed "s#.*/music/\\([a-z]\\).*#\\U\\1#" | tr -d '\n')"
  # 2026-12-12-247: IPv4 ingest by default (the IPv6 path to YouTube kept stalling TCP); RTMP_HOST=a.rtmp.youtube.com to undo.
  RTMP_HOST=${RTMP_HOST:-$(getent ahostsv4 a.rtmp.youtube.com | awk 'NR==1{print $1}')}; RTMP_HOST=${RTMP_HOST:-a.rtmp.youtube.com}
  if [ -n "${STREAM_URL:-}" ]; then TARGET="$STREAM_URL"; MODE="YouTube/RTMP (STREAM_URL)"
  elif [ -n "${STREAM_KEY:-}" ]; then TARGET="rtmp://$RTMP_HOST/live2/$STREAM_KEY"; MODE="YouTube/RTMP (STREAM_KEY)"
  elif [ -n "${STREAM_KEY_FILE:-}" ] && [ -s "$STREAM_KEY_FILE" ]; then TARGET="rtmp://$RTMP_HOST/live2/$(head -n1 "$STREAM_KEY_FILE" | tr -d '\r\n ')"; MODE="YouTube/RTMP (STREAM_KEY_FILE)"
  elif [ -n "${FLV_FILE:-}" ]; then TARGET="$FLV_FILE"; MODE="FLV file $FLV_FILE (test)"
  else TARGET=/dev/null; MODE="DRY RUN (FLV branch -> /dev/null)"; fi
  Xvfb $D -screen 0 1280x720x24 -nolisten tcp >$W/xvfb.log 2>&1 & echo $! >$W/xvfb.pid
  sleep 2
  # 2026-12-13brb: "We'll be right back" slate on :99 while Chromium warms up (started in background, ~4 s to appear); dismissed after WARM.
  "$HERE/brb-overlay.sh" start >/dev/null 2>&1 &
  DISPLAY=$D chromium --user-data-dir=$W/chrome-profile --no-first-run --no-default-browser-check \
    --disable-gpu --hide-scrollbars --disable-features=Translate,MediaRouter --mute-audio \
    --disable-background-networking --disable-sync --disable-breakpad --noerrdialogs --disable-infobars \
    --window-position=0,0 --window-size=1280,720 --kiosk --app="$URL" >$W/chrome.log 2>&1 & echo $! >$W/chrome.pid
  sleep ${WARM:-35}
  "$HERE/brb-overlay.sh" stop   # 2026-12-13brb: slate off, WeatherStar is already rendered
  # Stage-2 tee slaves: local UDP MPEG-TS hand-off to the RTMP pusher (never blocks the encoder) + optional HLS mirror.
  UDP=udp://127.0.0.1:${UDP_PORT:-5011}
  SLAVES="[f=mpegts:onfail=ignore]$UDP?pkt_size=1316"
  if [ "$LAN_PREVIEW" = 1 ]; then
    mkdir -p $HLS_DIR; rm -f $HLS_DIR/*.ts $HLS_DIR/*.m3u8
    SLAVES="$SLAVES|[f=hls:onfail=ignore:hls_time=2:hls_list_size=6:hls_flags=delete_segments+append_list+independent_segments:hls_segment_filename=$HLS_DIR/seg%05d.ts]$HLS_DIR/stream.m3u8"
    python3 "$HERE/../hls-preview/serve_hls.py" $HLS_PORT </dev/null >$W/http.log 2>&1 & echo $! >$W/http.pid
  fi
  # RTMP pusher: its own ffmpeg (copy only) reading the UDP feed. If YouTube stalls/closes the socket, a watchdog kills it after
  # ~20 s without progress and it reconnects in 3 s; the encoder, LAN HLS and Chrome are untouched. Never logs the URL.
  push_loop() {
    while :; do
      # 2026-12-12-wifi: send ONLY this RTMP connection out wlan0 (second-ISP) when, right now, wlan0 has an IPv4 address, policy
      # table 200 routes that address out wlan0 (installed by setup-wifi-rtmp-route.sh) and YouTube answers through it; otherwise use
      # the default route (eth0/primary-ISP) as before. Re-evaluated at every (re)connect. RTMP_IFACE=eth0 forces the default route.
      LA=""; ROUTE=eth0
      # 2026-12-13-eth1: prefer the wired second-ISP USB NIC (eth1, policy table 201, setup-eth1-rtmp-route.sh), then wlan0 (table 200),
      # else the default route (eth0/primary-ISP). RTMP_IFACE=eth0 forces eth0; RTMP_IFACE=wlan0 skips eth1; RTMP_IFACE=eth1 skips wlan0.
      EIP=$(ip -4 -o addr show dev eth1 scope global 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)
      WIP=$(ip -4 -o addr show dev wlan0 scope global 2>/dev/null | awk '{print $4}' | cut -d/ -f1 | head -1)
      if [ "${RTMP_IFACE:-auto}" != eth0 ] && [ "${RTMP_IFACE:-auto}" != wlan0 ] && [ -n "$EIP" ] \
         && ip rule show | grep -q "from $EIP lookup 201" \
         && ip route show table 201 2>/dev/null | grep -q '^default .*dev eth1' \
         && ip -4 route get "$RTMP_HOST" from "$EIP" 2>/dev/null | head -1 | grep -q 'dev eth1' \
         && [ "$(curl -s -m 4 --interface "$EIP" -o /dev/null -w '%{time_connect}' "telnet://$RTMP_HOST:1935" 2>/dev/null | tr -d '0.')" != "" ]; then
        LA="-local_addr $EIP"; ROUTE="eth1($EIP)"
      elif [ "${RTMP_IFACE:-auto}" != eth0 ] && [ "${RTMP_IFACE:-auto}" != eth1 ] && [ -n "$WIP" ] \
         && ip rule show | grep -q "from $WIP lookup 200" \
         && ip route show table 200 2>/dev/null | grep -q '^default .*dev wlan0' \
         && ip -4 route get "$RTMP_HOST" from "$WIP" 2>/dev/null | head -1 | grep -q 'dev wlan0' \
         && [ "$(curl -s -m 4 --interface "$WIP" -o /dev/null -w '%{time_connect}' "telnet://$RTMP_HOST:1935" 2>/dev/null | tr -d '0.')" != "" ]; then
        LA="-local_addr $WIP"; ROUTE="wlan0($WIP)"
      fi
      echo "$(date '+%F %T') rtmp connect: $MODE via $ROUTE" >>$W/rtmp.log
      ffmpeg -hide_banner -nostdin -loglevel warning -stats_period 5 -progress $W/rtmpprog.txt \
        -fflags +genpts+discardcorrupt -probesize 5M -analyzeduration 3M -thread_queue_size 4096 \
        -i "$UDP?fifo_size=1000000&overrun_nonfatal=1&timeout=20000000" -map 0:v -map 0:a -c copy -tag:v 7 -tag:a 10 \
        -bsf:a aac_adtstoasc -flvflags no_duration_filesize -rw_timeout 20000000 $LA -f flv "$TARGET" 2>&1 \
        | sed -u 's#live2/[^ |[]*#live2/[REDACTED]#g' >>$W/rtmp.log &
      FP=$!; sleep 15; last=""
      while kill -0 $FP 2>/dev/null; do
        cur=$(grep '^total_size=' $W/rtmpprog.txt 2>/dev/null | tail -1)
        if [ -n "$last" ] && [ "$cur" = "$last" ]; then echo "$(date '+%F %T') watchdog: no RTMP progress for 20 s, reconnecting" >>$W/rtmp.log; pkill -f -- "-progress $W/rtmpprog.txt"; fi
        last=$cur; sleep 20
      done
      wait $FP; echo "$(date '+%F %T') rtmp pusher exited, reconnecting in 3 s" >>$W/rtmp.log; rm -f $W/rtmpprog.txt; sleep 3
    done
  }
  push_loop & PUSH_PID=$!; echo $PUSH_PID >$W/push.pid
  # 2026-12-12-fps: -b:v 2500k (VBITRATE=): the Pi hardware encoder undershoots on static WeatherStar pages (~0.5 Mbps at 1500k), YouTube wants >=1 Mbps.
  # 2026-12-12-fps: NO -re on the PCM pipe. With -re the audio could only ever run at 1.0x, so if it started even slightly behind
  #   x11grab, FFmpeg 7's input scheduler kept pausing x11grab to wait for audio -> ~1.5 fps video, 200 kbps, bursty RTMP.
  #   Now x11grab (wall clock) is the only clock; the PCM pipe is pulled as fast as video needs it and the feeder simply blocks.
  # Stage 1: x11grab + endless audio (concat looped forever, resampled to one continuous 44.1 kHz stereo stream so 48k/44.1k
  # track changes cannot jump timestamps) -> h264_v4l2m2m + aac -> MPEG-TS pipe. Stage 2: -c copy tee (UDP->RTMP pusher + HLS).
  # Endless gapless audio: each playlist track is decoded in turn to raw 44.1 kHz stereo PCM into one named pipe, looping the
  # 300-entry mix forever. Raw PCM has no per-file timestamps, so a VBR MP3 whose duration the concat demuxer mis-estimated
  # (the 3:50 YouTube cut) or a 48k/44.1k switch can never jump the audio clock again.
  rm -f $W/audio.pcm; mkfifo $W/audio.pcm
  audio_feed() {
    while :; do
      mapfile -t TRK < <(sed -n "s/^file '\(.*\)'$/\1/p" $W/playlist.txt)
      for ((n=0; n<${#TRK[@]}; n++)); do
        f=${TRK[n]}; nx=${TRK[(n+1) % ${#TRK[@]}]}
        echo "$(date '+%F %T') $(basename "$f")" >>$W/audio.log
        ( sleep 20; cat "$nx" >/dev/null 2>&1 ) &   # 2026-12-12-fps: pre-read the next track into page cache
        ffmpeg -hide_banner -nostdin -loglevel error -i "$f" -vn -af aresample=44100 -ac 2 -f s16le - 2>>$W/audio.log || sleep 1
      done
    done | python3 "$HERE/pcmbuf.py" >$W/audio.pcm   # 2026-12-12-fps: 30 s elastic PCM cushion
  }
  audio_feed & echo $! >$W/audio.pid
  echo "started: $MODE"
  [ "$LAN_PREVIEW" = 1 ] && echo "LAN preview: http://$LAN_IP:$HLS_PORT/  VLC: http://$LAN_IP:$HLS_PORT/stream.m3u8"
  ffmpeg -hide_banner -nostdin -loglevel info -stats_period 5 -progress $W/ffprog.txt \
    -thread_queue_size 1024 -f x11grab -framerate ${FPS:-30} -video_size 1280x720 -draw_mouse 0 -i $D \
    -thread_queue_size 1024 -f s16le -ar 44100 -ac 2 -i $W/audio.pcm \
    -map 0:v -map 1:a -vf format=yuv420p,scale=1920:1080:flags=bilinear -c:v h264_v4l2m2m -b:v ${VBITRATE:-4500k} -qmin 1 -pix_fmt yuv420p -g 30 -bsf:v h264_metadata=aud=remove,dump_extra=freq=keyframe \
    -c:a aac -b:a 128k -ar 44100 -f mpegts pipe:1 2>$W/ffmpeg.log \
  | ffmpeg -hide_banner -nostdin -loglevel info -stats_period 5 -fflags +genpts -thread_queue_size 1024 -i pipe:0 -map 0:v -map 0:a -c copy \
    -f tee "$SLAVES" 2>$W/tee.log
  echo "$(date '+%F %T') encoder pipeline exited (rc=${PIPESTATUS[*]})"; exit 1;;
frame)
  DISPLAY=$D ffmpeg -hide_banner -loglevel error -y -f x11grab -draw_mouse 0 -video_size 1280x720 -i $D -frames:v 1 ${2:-$W/frame.png};;
playlist)
  select_playlist "$2" && gen_mix $W/playlist-sample.txt && echo "sample order (first 12): $(head -12 $W/playlist-sample.txt | sed "s#.*/music/\\([a-z]\\)[a-z]*/\\(.*\\)'#\\U\\1\\E:\\2#" | paste -sd'|')";;
stop)
  cleanup; echo stopped;;
esac
