"""Paced, read-only localhost origin. Only prebuilt assets in the explicit manifest can be requested."""

from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlsplit
from pathlib import Path
import sys, json, time, re

root = Path(sys.argv[1])
info = json.loads((root / "pack.json").read_text())
rate = int(sys.argv[2]) if len(sys.argv) > 2 else 125000
files = {}


def register(name, path, mime="application/octet-stream", br=False, pace=True):
    files["/" + name] = (Path(path).read_bytes(), mime, br, pace)


for name in [*info["pages"], "shared"]:
    register(name, root / (name + ".br"), br=True)
    if name != "shared":
        register(name + ".patch", root / (name + ".patch.br"), br=True)
if (root / "offpulse.seed.br").exists():
    register("offpulse.seed", root / "offpulse.seed.br", br=True)
for name in ["runtime.js", "boost.js", "race.js", "race.html"]:
    register(
        name,
        name,
        "text/javascript" if name.endswith(".js") else "text/html; charset=utf-8",
        pace=False,
    )
for slug in ["m05", "m08", "m14"]:
    for ext, mime in [
        ("jpg", "image/jpeg"),
        ("avif", "image/avif"),
        ("mp4", "video/mp4"),
        ("-45.mp4", "video/mp4"),
    ]:
        name = slug + ("" if ext.startswith("-") else ".") + ext
        register(name, root / name, mime)
if (root / "synthetic").exists():
    raw, mime, br, pace = files["/race.html"]
    for old, new in [
        ("OFFPULSE", "Start"),
        ("Leccy Life London", "Sample A"),
        ("Breakaway Flight Lab", "Sample B"),
        ("earth (modded)", "Sample C"),
        ("Local replay", "Synthetic replay"),
    ]:
        raw = raw.replace(old.encode(), new.encode())
    files["/race.html"] = (raw, mime, br, pace)


class Replay(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        if path == "/":
            path = "/race.html"
        if path not in files:
            return self.send_error(404)
        data, mime, br, pace = files[path]
        total = len(data)
        bounds = (
            re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
            if mime == "video/mp4"
            else None
        )
        if bounds:
            lo, hi = int(bounds[1]), min(int(bounds[2] or total - 1), total - 1)
            if lo > hi:
                return self.send_error(416)
            data = data[lo : hi + 1]
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {lo}-{hi}/{total}")
        else:
            self.send_response(200)
        if mime == "video/mp4":
            self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        if br:
            self.send_header("Content-Encoding", "br")
        self.end_headers()
        start = time.monotonic()
        try:
            for i in range(0, len(data), 4096):
                chunk = data[i : i + 4096]
                if pace and rate:
                    time.sleep(
                        max(0, start + (i + len(chunk)) / rate - time.monotonic())
                    )
                self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Replay)
if "--url" in sys.argv:
    print(
        f"Open http://127.0.0.1:{server.server_port}/?mode=fast in Chromium. Press Ctrl+C to stop.",
        flush=True,
    )
else:
    print(server.server_port, flush=True)
server.serve_forever()
