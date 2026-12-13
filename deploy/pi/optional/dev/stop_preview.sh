#!/bin/bash
R=/tmp/ws4kp-hls-run
for n in http hls ffmpeg chrome xvfb; do [ -f $R/$n.pid ] && kill $(cat $R/$n.pid) 2>/dev/null; done
sleep 2; pkill -u <USER> -f "hlsprev-profile" 2>/dev/null; sleep 1
rm -rf $R/hlsprev-profile $R/*.pid /tmp/ws4kp-hls/*.ts /tmp/ws4kp-hls/*.m3u8; echo stopped
