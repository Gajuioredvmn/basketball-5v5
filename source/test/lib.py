"""Serve the local build and run the browser tests with Playwright and Pillow."""
import asyncio
import base64
import functools
import http.server
import io
import os
from pathlib import Path
import shutil
import subprocess
import threading

from PIL import Image
from playwright.async_api import async_playwright



class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(port=8123):
    """Serve ROOT (default: ../dist, the local build). ROOT=<repo root> serves the released build instead."""
    root = os.environ.get('ROOT', Path(__file__).resolve().parents[1] / 'dist')
    handler = functools.partial(Quiet, directory=root)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


async def browser(pw):
    executable = os.environ.get('CHROMIUM') or shutil.which('chromium')
    if not executable and not os.path.exists(pw.chromium.executable_path):
        executable = shutil.which('google-chrome')  # Playwright's bundled Chromium is not installed: use the system Chrome
    return await pw.chromium.launch(executable_path=executable, args=[
        '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])


def img(data_url):
    """Decode a canvas.toDataURL() string into an RGB image."""
    return Image.open(io.BytesIO(base64.b64decode(data_url.split(',')[1]))).convert('RGB')


def grid(ims, n, out, q=95):
    w, h = ims[0].size
    image = Image.new('RGB', (n*w, ((len(ims)+n-1)//n)*h))
    for i, shot in enumerate(ims):
        image.paste(shot, ((i%n)*w, (i//n)*h))
    image.save(out, quality=q)
