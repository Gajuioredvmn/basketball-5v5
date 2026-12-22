import asyncio, base64, io, os, subprocess, http.server, threading, functools
from playwright.async_api import async_playwright
from PIL import Image
ROOT = '/home/claude'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(port=8123):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=ROOT)); threading.Thread(target=s.serve_forever, daemon=True).start(); return s
def img(d): return Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB')
async def browser(p): return await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
def grid(ims, cols, path, q=88):
    w, h = ims[0].size; rows = (len(ims) + cols - 1) // cols; G = Image.new('RGB', (w * cols, h * rows))
    for i, im in enumerate(ims): G.paste(im, ((i % cols) * w, (i // cols) * h))
    G.save(path, quality=q)
