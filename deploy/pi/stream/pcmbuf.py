#!/usr/bin/env python3
# 2026-12-12-fps: elastic PCM cushion between the audio feeder and the encoder. Reads raw PCM from stdin as fast as the
# feeder produces it (up to CAP bytes, default 30 s of 44.1 kHz s16 stereo) and writes it to stdout as the encoder pulls it,
# so a slow track open/decode (SD-card I/O, cover art, swap) can never starve the encoder's audio input.
import os, sys, threading, collections
CAP = int(sys.argv[1]) if len(sys.argv) > 1 else 44100 * 4 * 30
buf = collections.deque(); size = 0; eof = False; cv = threading.Condition()
def reader():
    global size, eof
    while True:
        d = os.read(0, 65536)
        with cv:
            if not d:
                eof = True; cv.notify_all(); return
            while size >= CAP: cv.wait()
            buf.append(d); size += len(d); cv.notify_all()
threading.Thread(target=reader, daemon=True).start()
try:
    while True:
        with cv:
            while not buf and not eof: cv.wait()
            if not buf: break
            d = buf.popleft(); size -= len(d); cv.notify_all()
        mv = memoryview(d)
        while mv: mv = mv[os.write(1, mv):]
except BrokenPipeError:
    pass
