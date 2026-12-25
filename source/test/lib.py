"""Serve the local build and run the browser tests with Playwright and Pillow."""
import functools
import http.server
import io
import os
from pathlib import Path
import shutil
import threading

from PIL import Image
from playwright.async_api import async_playwright



class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(port):
    root = os.environ.get('ROOT', Path(__file__).resolve().parents[1] / 'dist')
    handler = functools.partial(Quiet, directory=root)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


async def browser(pw):
    executable = os.environ.get('CHROMIUM') or shutil.which('chromium')
    return await pw.chromium.launch(executable_path=executable, args=[
        '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])


def grid(ims, n, out, q=95):
    w, h = ims[0].size
    image = Image.new('RGB', (n*w, ((len(ims)+n-1)//n)*h))
    for i, shot in enumerate(ims):
        image.paste(shot, ((i%n)*w, (i//n)*h))
    image.save(out, quality=q)
