# PNGtuber Studio
Turns a two-person recording and PNG avatars into a talking video. Runs fully in the browser; nothing is uploaded.

## Run
    python -m http.server 8000     # then open http://localhost:8000
Opening index.html directly will not work (ES modules need a server).

## Deploy
Push to `main`, then set Settings > Pages > Source to **GitHub Actions**.

## Architecture
    files -> store.js (IndexedDB)
    audio -> audio.js (decode, loudness, playback) -> main.js (state) -> render.js (canvas)
                              |                                             |
                              +---------------> exporter.js <---------------+ -> MP4/WebM

## Test
    pip install playwright && playwright install chromium   # ffmpeg also required
    python -m http.server 8000 & python tests/e2e.py
