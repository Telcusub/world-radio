#!/usr/bin/env python3
"""icons-svg/*.svg (from app-icons.mjs) to PNG files in next/icons, drawn by Chrome. Run in the folder that holds icons-svg."""
import asyncio, glob, os, io
from PIL import Image
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "next", "icons")


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for f in sorted(glob.glob("icons-svg/*.svg")):
            name = os.path.basename(f)[:-4]
            pg = await b.new_page(viewport={"width": 512, "height": 512}, device_scale_factor=2)
            await pg.set_content(f"<body style='margin:0'>{open(f).read()}")
            big = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB"); await pg.close()
            for size in ((512,) if name.endswith("maskable") else (180, 192, 512)):
                big.resize((size, size), Image.LANCZOS).save(f"{OUT}/{name}-{size}.png")
        await b.close()
asyncio.run(main())
