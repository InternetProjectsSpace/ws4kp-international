#!/usr/bin/env python3
import os, sys
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8098
ROOT = "/tmp/ws4kp-hls"; HERE = os.path.dirname(os.path.abspath(__file__))
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, ctype, body, nostore=True):
        self.send_response(code)
        self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        if nostore: self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD": self.wfile.write(body)
    do_HEAD = None
    def do_GET(self):
        p = self.path.split("?")[0]
        if p in ("/", "/index.html"):
            return self.send(200, "text/html; charset=utf-8", open(os.path.join(HERE, "index.html"), "rb").read())
        name = os.path.basename(p)
        if name == "stream.m3u8" or (name.startswith("seg") and name.endswith(".ts")):
            try: data = open(os.path.join(ROOT, name), "rb").read()
            except OSError: return self.send(404, "text/plain", b"not found")
            if name.endswith(".m3u8"): return self.send(200, "application/vnd.apple.mpegurl", data)
            return self.send(200, "video/mp2t", data, nostore=False)
        self.send(404, "text/plain", b"not found")
    def do_OPTIONS(self): self.send(204, "text/plain", b"")
del H.do_HEAD
H.do_HEAD = H.do_GET
ThreadingHTTPServer.daemon_threads = True
ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
