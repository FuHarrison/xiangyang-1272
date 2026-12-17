"""Compare the fixed shadow cache against a direct redraw at identical times."""
import base64
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

out = Path('reviews') / ('round-' + sys.argv[1])
out.mkdir(exist_ok=True, parents=True)


def fixed_clock(route):
    # Only the browser response changes. The dynamic pass still runs every frame.
    response = route.fetch()
    code = response.text()
    replacements = [
        ('let last=performance.now()', 'let last=1100-1000/48'),
        ('function draw(now){', '''function draw(now){
            now=1100+frame*(1000/48)
            if(frame===6 || frame===20 || frame===24)guide.view(frame===6 ? 0 : frame===20 ? 8 : 15)
        '''),
        ('frame++', '''frame++
            if([12,24,33].includes(frame))window.pictures.push({
              frame,src:renderer.domElement.toDataURL(),gl:renderer.getContext().getError(),
              triangles:renderer.info.render.triangles,draws:renderer.info.render.calls
            })
        '''),
        ('requestAnimationFrame(draw)', 'if(frame<33)requestAnimationFrame(draw)')
    ]
    for original, replacement in replacements:
        assert code.count(original) == 1, 'Review time hook needs updating: ' + original
        code = code.replace(original, replacement)
    route.fulfill(response=response, body=code)


def redraw(route):
    response = route.fetch()
    code = response.text()
    assert 'boundary.castShadow=true' in code
    route.fulfill(response=response, body=code.replace('boundary.castShadow=true', 'boundary.castShadow=false'))


issues = []
stats = {}
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chromium", headless=True, args=[
        '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    page.on('pageerror', lambda e: issues.append(str(e)))
    page.on('console', lambda msg: issues.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script("""window.pictures=[]
        let seed=827
        Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}""")
    page.route('**/src/scene.js*', fixed_clock)
    for name in ('cached', 'direct'):
        if name == 'direct':
            page.route('**/src/shadowCache.js*', redraw)
        page.goto('http://127.0.0.1:5173/?review',wait_until='commit',timeout=60000)
        page.wait_for_function('window.pictures.length===3 || window.sceneError', timeout=90000)
        assert not issues, issues
        stats[name] = page.evaluate('window.pictures')
        for shot in stats[name]:
            path = out / f"{name}{shot['frame']}.png"
            path.write_bytes(base64.b64decode(shot.pop('src').split(',')[1]))
            assert shot['gl'] == 0, shot
    browser.close()

for cached, direct in zip(stats['cached'], stats['direct'], strict=True):
    frame = cached['frame']
    with Image.open(out / f'cached{frame}.png') as a, Image.open(out / f'direct{frame}.png') as b:
        delta = ImageChops.difference(a.convert('RGB'), b.convert('RGB'))
        cached['maxDelta'] = max(hi for lo, hi in delta.getextrema())
    print(cached, direct)
(out / 'checks.json').write_text(json.dumps(stats, indent=2), encoding='utf8')
assert len(stats['cached']) == 3
for cached, direct in zip(stats['cached'], stats['direct'], strict=True):
    assert cached['triangles'] < direct['triangles'] and cached['draws'] < direct['draws']
    assert cached['maxDelta'] <= 1, cached
