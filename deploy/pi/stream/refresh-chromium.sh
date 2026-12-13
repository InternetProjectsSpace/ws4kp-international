#!/bin/bash
# refresh-chromium.sh -- 2026-12-13brb: restart ONLY the kiosk Chromium (clears its memory creep) behind a "We'll be right back" slate.
# Xvfb, the audio feeder, the FFmpeg encoder, the HLS mirror and the YouTube RTMP pusher are never touched, so the stream and music never stop.
# Run by weatherstar-chromium-refresh.timer daily at 04:00 ART; safe to run by hand.  Flags below MUST match stream.sh's Chromium launch.
D=${DISP:-:99}; W=/tmp/stream-test; HERE="$(cd "$(dirname "$0")" && pwd)"; WARM=${WARM:-35}
PROF=$W/chrome-profile; LOG=$W/refresh.log
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
log() { echo "$(date '+%F %T') refresh: $*" | tee -a $LOG; }
# one refresh at a time (a second invocation exits immediately instead of queueing)
exec 9>$W/refresh.lock; flock -n 9 || { log "another refresh is already running, exiting"; exit 0; }
# single source of truth for the page URL = stream.sh
URL=$(sed -n "s/^D=.*URL='\([^']*\)'.*/\1/p" "$HERE/stream.sh" | head -1)
[ -n "$URL" ] || { log "could not read URL from stream.sh"; exit 1; }
chrome_rss() { ps -u <USER> -o rss=,args= | grep -F -- "user-data-dir=$PROF" | grep -v grep | awk '{s+=$1} END{printf "%d", s/1024}'; }
main_pid()   { ps -u <USER> -o pid=,args= | grep -F -- "user-data-dir=$PROF" | grep -v -e '--type=' -e grep | awk 'NR==1{print $1}'; }
launch_chromium() {
  rm -f "$PROF"/Singleton{Lock,Cookie,Socket}
  UNIT=weatherstar-chromium-$(date +%H%M%S)
  # own transient unit so it survives this oneshot service ending (and is still killed by stream.sh's pkill on a full restart)
  systemd-run --user --quiet --collect --unit=$UNIT -E DISPLAY=$D \
    -p StandardOutput=append:$W/chrome.log -p StandardError=append:$W/chrome.log \
    chromium --user-data-dir=$PROF --no-first-run --no-default-browser-check \
    --disable-gpu --hide-scrollbars --disable-features=Translate,MediaRouter --mute-audio \
    --disable-background-networking --disable-sync --disable-breakpad --noerrdialogs --disable-infobars \
    --window-position=0,0 --window-size=1280,720 --kiosk --app="$URL" || return 1
  sleep 1; systemctl --user show -p MainPID --value $UNIT >$W/chrome.pid
  log "chromium relaunched (unit $UNIT, pid $(cat $W/chrome.pid))"
}
STOPPED=0
cleanup() {
  rc=$?
  # if we killed Chromium but never got a new one up, try once more so the stream is never left on the slate with no page
  if [ $STOPPED = 1 ] && [ -z "$(main_pid)" ]; then log "chromium not running at exit, relaunching"; launch_chromium; sleep $WARM; fi
  "$HERE/brb-overlay.sh" stop; log "overlay closed (rc=$rc)"
}
trap cleanup EXIT
# --- 1. preconditions
systemctl --user is-active -q weatherstar-youtube || { log "weatherstar-youtube is not active, aborting"; exit 1; }
pgrep -u <USER> -f "Xvfb $D " >/dev/null || { log "Xvfb $D not running, aborting"; exit 1; }
OLD=$(main_pid); [ -n "$OLD" ] || log "no Chromium main process found (will just launch one)"
RSS_BEFORE=$(chrome_rss); log "start: chromium RSS ${RSS_BEFORE} MB (pid ${OLD:-none}), temp $(vcgencmd measure_temp 2>/dev/null)"
# --- 2. slate on, give it 1-2 s to reach the capture
"$HERE/brb-overlay.sh" start || { log "could not show BRB slate, aborting (stream untouched)"; exit 1; }
sleep 1
# --- 3. stop ONLY chromium (main + its children are all tagged with our profile dir)
STOPPED=1
pkill -TERM -u <USER> -f -- "user-data-dir=$PROF"
for i in $(seq 1 20); do pgrep -u <USER> -f -- "user-data-dir=$PROF" >/dev/null || break; sleep 0.5; done
pkill -KILL -u <USER> -f -- "user-data-dir=$PROF" 2>/dev/null; sleep 1
# --- 4. drop re-creatable caches only (cookies / local storage / prefs stay)
for p in "Default/Cache" "Default/Code Cache" "Default/GPUCache" "Default/DawnGraphiteCache" "Default/DawnWebGPUCache" \
         "Default/Service Worker/CacheStorage" "Default/Service Worker/ScriptCache" GrShaderCache ShaderCache GraphiteDawnCache component_crx_cache; do
  rm -rf "$PROF/$p"
done
# --- 5. relaunch with the same flags and wait for WeatherStar to render behind the slate
launch_chromium || { log "relaunch FAILED"; exit 1; }
sleep $WARM
NEW=$(main_pid); [ -n "$NEW" ] && kill -0 "$NEW" 2>/dev/null || { log "chromium is not running after warm-up"; exit 1; }
# --- 6. slate off (trap does it too) -> WeatherStar is already painted underneath
"$HERE/brb-overlay.sh" stop
log "done: chromium RSS ${RSS_BEFORE} MB -> $(chrome_rss) MB, temp $(vcgencmd measure_temp 2>/dev/null)"
trap - EXIT; exit 0
