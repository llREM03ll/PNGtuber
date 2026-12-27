"""Browser export test. Needs playwright, ffmpeg and the app served on :8000."""
import math, struct, subprocess, wave
from playwright.sync_api import sync_playwright

def tone(path, start, end, seconds=4, rate=44100):
    with wave.open(path, 'w') as w:
        w.setparams((1, 2, rate, 0, 'NONE', ''))
        w.writeframes(b''.join(struct.pack('<h', int(12000 * math.sin(i / 10)) if start <= i / rate < end else 0)
                               for i in range(seconds * rate)))

def export(page, name):
    page.click('#exp')
    page.wait_for_selector('#out a', timeout=30000)
    with page.expect_download() as d:
        page.click('#out a')
    path = f'/tmp/{name}-{d.value.suggested_filename}'
    d.value.save_as(path)
    info = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-show_entries',
                           'stream=codec_type,codec_name,nb_read_packets', '-of', 'csv=p=0', path],
                          capture_output=True, text=True, check=True).stdout
    assert 'video' in info and 'audio' in info, info
    print(name, path, info.split())

tone('/tmp/a.wav', 0, 2)
tone('/tmp/b.wav', 2, 4)
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:8000')
    page.set_input_files('#a0', '/tmp/a.wav')
    page.wait_for_selector('text=Audio ready.')
    page.click('#mark')
    page.keyboard.down('1')
    page.wait_for_timeout(1500)
    page.keyboard.up('1')
    page.click('#stop')
    saved = '''() => new Promise(res => { indexedDB.open('pngtuber-studio').onsuccess = e => {
        const r = e.target.result.transaction('kv').objectStore('kv').get('marks');
        r.onsuccess = () => res(r.result[0].filter(Boolean).length); }; })'''
    before = page.evaluate(saved)
    page.click('#line', position={'x': 1, 'y': 20})
    page.click('#mark')  # re-mark the start while holding nothing
    page.wait_for_timeout(800)
    page.click('#stop')
    page.wait_for_timeout(300)
    after = page.evaluate(saved)
    assert 0 < after < before, (before, after)
    print('override', before, '->', after)
    export(page, 'marked')
    page.reload()
    page.wait_for_selector('text=Saved project restored.')
    export(page, 'restored')
    page.set_input_files('#a1', '/tmp/b.wav')
    page.wait_for_selector('text=Audio ready.')
    export(page, 'two')
    assert not errors, errors
    browser.close()
print('PASS')
