#!/bin/bash
# Local 480p/30fps (was 15fps until 2026-12-11) HLS preview mirroring ~/weatherstar/stream-test/stream.sh (YouTube settings), output -> HLS in /tmp.
# Does not touch stream-test/ (read-only). Uses its own display :98 and /tmp/ws4kp-hls-run.
D=:98; PORT=${PORT:-8098}; FPS=${FPS:-30}
H=<WEATHERSTAR_DIR>; HERE="$(cd "$(dirname "$0")" && pwd)"
R=/tmp/ws4kp-hls-run; O=/tmp/ws4kp-hls
URL='http://127.0.0.1:8093/index.html?settings-kiosk-checkbox=true&settings-wide-checkbox=true&settings-hideWebamp-checkbox=true&settings-scanLines-checkbox=false&settings-speed-select=1.5&latLonQuery=Buenos%20Aires%2C%20ARG&latLon=%7B%22lat%22%3A-34.6131%2C%22lon%22%3A-58.3772%7D'
"$HERE/stop_preview.sh" >/dev/null 2>&1
mkdir -p $R $O; rm -f $O/*.ts $O/*.m3u8
# playlist: same source as stream.sh (stream-test/playlist.txt, read-only), repeated 40x
if [ -f $H/stream-test/playlist.txt ]; then for i in $(seq 40); do cat $H/stream-test/playlist.txt; done > $R/playlist.txt
else echo "no playlist"; exit 1; fi
Xvfb $D -screen 0 854x480x24 -nolisten tcp >$R/xvfb.log 2>&1 & echo $! >$R/xvfb.pid
sleep 2
DISPLAY=$D chromium --user-data-dir=$R/hlsprev-profile --no-first-run --no-default-browser-check \
  --disable-gpu --hide-scrollbars --disable-features=Translate,MediaRouter --mute-audio \
  --disable-background-networking --disable-sync --disable-breakpad --noerrdialogs --disable-infobars \
  --window-position=0,0 --window-size=854,480 --kiosk --app="$URL" >$R/chrome.log 2>&1 & echo $! >$R/chrome.pid
sleep ${WARM:-20}
# Stage 1: exact stream.sh encode (hw h264_v4l2m2m) -> MPEG-TS on a pipe, with SPS/PPS re-inserted at each keyframe
# (the hardware encoder emits no in-band SPS/PPS, which makes HLS segments undecodable). Stage 2: remux (-c copy) to HLS.
nohup bash -c "ffmpeg -hide_banner -nostdin -loglevel info -stats_period 5 -progress $R/ffprog.txt \\
  -f x11grab -framerate $FPS -video_size 854x480 -draw_mouse 0 -i $D \\
  -re -f concat -safe 0 -i $R/playlist.txt \\
  -map 0:v -map 1:a -c:v h264_v4l2m2m -b:v 1500k -pix_fmt yuv420p -g 60 -bsf:v h264_metadata=aud=remove,dump_extra=freq=keyframe \\
  -c:a aac -b:a 128k -ar 44100 -f mpegts pipe:1 2>$R/ffmpeg.log \\
 | ffmpeg -hide_banner -nostdin -loglevel warning -fflags +genpts -i pipe:0 -c copy \\
  -f hls -hls_time 2 -hls_list_size 6 -hls_flags delete_segments+append_list+independent_segments \\
  -hls_segment_filename $O/seg%05d.ts $O/stream.m3u8 2>$R/hls.log" </dev/null >/dev/null 2>&1 &
sleep 3; pgrep -u <USER> -f "^ffmpeg .*-i $D " | head -1 >$R/ffmpeg.pid; pgrep -u <USER> -f "^ffmpeg .*pipe:0" | head -1 >$R/hls.pid
nohup python3 "$HERE/serve_hls.py" $PORT </dev/null >$R/http.log 2>&1 &
echo $! >$R/http.pid
echo "started: http://<PI_LAN_IP>:$PORT/  VLC: http://<PI_LAN_IP>:$PORT/stream.m3u8"
