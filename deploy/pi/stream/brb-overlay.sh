#!/bin/bash
# brb-overlay.sh start|stop|status  -- show/hide the BRB slate on the capture display (default :99). Idempotent.
D=${DISP:-:99}; W=/tmp/stream-test; HERE="$(cd "$(dirname "$0")" && pwd)"; PIDF=$W/brb-overlay.pid
IMG=${BRB_IMG:-$HERE/brb-720p.png}
alive() { [ -s $PIDF ] && kill -0 "$(cat $PIDF)" 2>/dev/null; }
case "$1" in
start)
  [ -f "$IMG" ] || { echo "brb: missing $IMG" >&2; exit 1; }
  alive && exit 0
  DISPLAY=$D setsid python3 "$HERE/brb-overlay.py" "$IMG" </dev/null >$W/brb-overlay.log 2>&1 & echo $! >$PIDF
  # Tk needs ~5 s to import + decode the PNG on a loaded Pi: wait (max 20 s) until the window is really mapped, then settle
  for i in $(seq 1 40); do alive || break; DISPLAY=$D xwininfo -root -tree 2>/dev/null | grep -q '"tk": ("tk" "Tk")' && break; sleep 0.5; done
  sleep ${BRB_SETTLE:-1.5}
  alive || { echo "brb: overlay failed to start: $(tail -2 $W/brb-overlay.log)" >&2; exit 1; };;
stop)
  if [ -s $PIDF ]; then kill "$(cat $PIDF)" 2>/dev/null; sleep 0.3; kill -9 "$(cat $PIDF)" 2>/dev/null; fi
  pkill -u <USER> -f "brb-overlay.py" 2>/dev/null; rm -f $PIDF; exit 0;;
status) alive && echo "overlay on (pid $(cat $PIDF))" || echo "overlay off";;
*) echo "usage: $0 start|stop|status"; exit 2;;
esac
