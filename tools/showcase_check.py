"""Uninterrupted GPU samples, LOD and pan survey. Pass a run name and server URL."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, math, sys
with sync_playwright() as pw:
    b=pw.chromium.launch(channel="chromium", headless=True,args=['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    page=b.new_page(viewport={'width':1920,'height':1080})
    dst=Path('reviews')/('round-'+sys.argv[1])
    dst.mkdir(exist_ok=True,parents=True)
    issues=[]
    page.on('pageerror',lambda e:issues.append(str(e)))
    page.on('console',lambda m:issues.append(m.text) if m.type=='error' else None)
    url=sys.argv[2].rstrip('/')+'/' if len(sys.argv)>2 else 'http://127.0.0.1:5173/'
    r=page.goto(url+'?review',wait_until='commit',timeout=60000)
    print(r.status,flush=True)
    page.wait_for_function("window.review || window.sceneError",timeout=100000)
    report={'issues':issues,'views':[]}
    report['browser']=b.version
    report['resolution']=page.viewport_size
    report['gpu']=page.evaluate("""()=>{const gl=document.querySelector('main canvas').getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}""")
    print('ready',page.evaluate("window.review.loaded.length"),report['gpu'],flush=True)
    page.mouse.click(460,360)
    page.wait_for_function("review.audio().state==='running'")
    report['audio']=page.evaluate('review.audio()')
    for i,name in [(0,'opening'),(2,'brazier'),(5,'fire'),(15,'trees'),(3,'gate'),(30,'lane'),(0,'tour')]:
        page.evaluate('i=>review.view(i)',i)
        page.wait_for_timeout(4400 if name=='opening' else 1200)
        if name=='tour':page.evaluate("document.querySelector('#tour').click()")
        info=page.evaluate("""async ms=>{
          const start=performance.now()
          const slices=[]
          let h=0
          function tick(){
            const s=Math.floor((performance.now()-start)/1000)
            slices[s]=(slices[s]||0)+1
            h=requestAnimationFrame(tick)
          }
          h=requestAnimationFrame(tick)
          const r=await review.sample(ms)
          cancelAnimationFrame(h)
          r.seconds=slices.slice(0,Math.floor(ms/1000))
          return r
        }""",14900 if name=='tour' else 10100)
        print(name,info['fps'],info['seconds'],info['glError'],flush=True)
        report['views'].append(dict(name=name,**info))
        report['events']=page.evaluate('review.audio().events')
        (dst/'production.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    assert not issues and not any(v['glError'] for v in report['views'])
    # Verify the LOD hysteresis on both approaches before the pan survey.
    series=page.evaluate("""async ()=>{
        const frames=[]
        for(const z of [0,-8,-9,-10,-10.5,-12,-13,-14,-15,-14,-13,-12,-10,-9,-8,0]){
            review.view([0,1.34,z,0,.15,54])
            await new Promise(requestAnimationFrame)
            const {bladeFaces,roadNear}=review.metrics()
            frames.push({z,bladeFaces,roadNear})
        }
        return frames
    }""")
    assert series[0]['bladeFaces']==series[-1]['bladeFaces']==[4,4]
    assert series[8]['bladeFaces']==[12,12]
    report['lod']=series
    # At 16:9, 65 degrees vertically gives adjacent quarter turns overlap.
    angles=[(0,z,i*math.pi/2,.04) for z in (0,-11.1,-25.37) for i in range(4)]
    angles+=[(-3.46,1.58,2.42,.81),(3.49,1.52,-2.32,-.8),
             (-2.48,-27.69,.89,-.59),(3.3,-26.16,-1.12,.78)]
    for i,(x,z,yaw,pitch) in enumerate(angles):
        page.evaluate("pose=>review.view(pose)",[x,1.34,z,yaw,pitch,65])
        page.wait_for_timeout(360)
        page.screenshot(path=str(dst/f'angle-{i:02}.jpg'),quality=95)
    report['angles']=angles
    report['glError']=page.evaluate("document.querySelector('canvas').getContext('webgl2').getError()")
    (dst/'production.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    assert not report['glError'] and not issues,issues
    b.close()
