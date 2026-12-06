#!/usr/bin/env python3
"""
TRACTOR WALA — PWA आइकन बनाओ (SVG → PNG)

logo SVG को Chromium से रेंडर करके 192 / 512 / 180 वाले PNG बनाता है
(manifest + apple-touch-icon के लिए)।

चलाना:  python3 tools/make-icons.py
"""
import os
import sys
import asyncio

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SVG = os.path.join(ROOT, "src", "assets", "tractor-logo.svg")
OUT = {
    "assets/icon-192.png": 192,
    "assets/icon-512.png": 512,
    "assets/apple-touch-icon.png": 180,
}

HTML = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:transparent}
#wrap{width:%(s)dpx;height:%(s)dpx;display:flex;align-items:center;justify-content:center;
      background:#f7f1e3;border-radius:%(r)dpx;overflow:hidden}
#wrap svg{width:%(s)dpx;height:%(s)dpx;display:block}
</style></head><body><div id="wrap">%(svg)s</div></body></html>"""


async def main():
    if not os.path.exists(SVG):
        print("logo नहीं मिला:", SVG)
        return 1
    svg = open(SVG, encoding="utf-8").read()
    svg = svg.replace('id="rough"', 'id="roughI"').replace('id="body"', 'id="bodyI"')
    svg = svg.replace('url(#rough)', 'url(#roughI)').replace('url(#body)', 'url(#bodyI)')

    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        for name, size in OUT.items():
            radius = int(size * 0.18)
            html = HTML % {"s": size, "r": radius, "svg": svg}
            pg = await (await b.new_context(viewport={"width": size, "height": size},
                                            device_scale_factor=1)).new_page()
            await pg.set_content(html)
            await pg.wait_for_timeout(350)
            path = os.path.join(ROOT, name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            await pg.screenshot(path=path, omit_background=True)
            await pg.close()
            print("बना:", name, "%dpx" % size, "%.1f KB" % (os.path.getsize(path) / 1024))
        await b.close()
    return 0


sys.exit(asyncio.run(main()))
