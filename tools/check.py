"""Repeatable local Chromium test. Run with python -B tools/check.py 1."""
from pathlib import Path
import sys, json, base64
from playwright.sync_api import sync_playwright
resolution=[1920,1080] if '--hd' in sys.argv else [1600,900]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chromium", headless=True,
        args=['--enable-gpu','--ignore-gpu-blocklist','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding'])
    page=browser.new_page(viewport={'width':resolution[0],'height':resolution[1]},device_scale_factor=1)
    notes=[]
    def log(msg):
        if msg.type in ('error','warning'):
            notes.append([msg.type,msg.text])
            print(msg.type,msg.text[:3500],flush=True)
    page.on('console',log)
    page.on('pageerror',lambda err:(notes.append(['exception',str(err)]),print(err,flush=True)))
    page.on('requestfailed',lambda req: notes.append(['failed',req.url,req.failure]))
    gpu=page.evaluate("""() => {
      const gl=document.createElement('canvas').getContext('webgl2')
      if(!gl)return 'No WebGL2'
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }""")
    print('GPU',gpu,flush=True)
    if len(sys.argv)<2: sys.exit()
    out=Path('reviews') / ('round-'+sys.argv[1])
    out.mkdir(exist_ok=True,parents=True)
    result={'browser':browser.version,'gpu':gpu,'resolution':resolution,'views':[],'messages':notes}
    polish='--lighting' in sys.argv
    def capture_pair(label='opening'):
        # Copy the WebGL back buffer in the drawing RAF, before presentation.
        # Encode after both snapshots, outside of FPS sampling.
        shots=page.evaluate("""async () => {
          const surface=document.querySelector('main canvas')
          const buffers=[0,1].map(()=>{
            const c=document.createElement('canvas')
            c.width=surface.width;c.height=surface.height
            return c.getContext('2d',{alpha:false})
          })
          const info=[]
          await new Promise(resolve=>{
            function grab(t){
              if(!info.length||t-info[0].timestamp>=1999.99){
                buffers[info.length].drawImage(surface,0,0)
                info.push({timestamp:t,...window.review.weather()})
              }
              if(info.length<2)requestAnimationFrame(grab)
              else resolve()
            }
            requestAnimationFrame(grab)
          })
          return info.map((data,i)=>({...data,png:buffers[i].canvas.toDataURL('image/png').split(',')[1]}))
        }""")
        for idx,shot in enumerate(shots):
            name=label if idx==0 else label+'-plus-2s'
            (out/(name+'.png')).write_bytes(base64.b64decode(shot.pop('png')))
        assert shots[0]['pose']==shots[1]['pose']
        if label=='opening':
            result['windFrames']=shots
            result['snapshotIntervalMs']=round(shots[1]['timestamp']-shots[0]['timestamp'],2)
        result.setdefault('captures',{})[label]=shots
        if label=='notice':
            assert shots[0]['paperEdge']!=shots[1]['paperEdge'],'paper did not move'
        print('wind pair',shots,flush=True)
    def sample(ms):
        return page.evaluate("""async ms=>{
          const start=performance.now(),frames=[start]
          let maxFocus=0
          let handle=0
          function tick(){
            frames.push(performance.now())
            maxFocus=Math.max(maxFocus,window.review.focus?.x??0)
            handle=requestAnimationFrame(tick)
          }
          handle=requestAnimationFrame(tick)
          const info=await window.review.sample(ms)
          cancelAnimationFrame(handle)
          const elapsed=frames.at(-1)-start
          const seconds=[]
          for(let i=0;i<Math.floor(elapsed/1000);i++)
            seconds.push(frames.filter(t=>t>start+i*1000&&t<=start+(i+1)*1000).length)
          info.maxFocus=maxFocus
          info.oneSecondCounts=seconds
          info.minOneSecond=seconds.length?Math.min(...seconds):null
          return info
        }""",ms)
    def impact(kind):
        # Await a real collision, without seeding an extra event or stopping time.
        shot=page.evaluate("""async kind=>{
          const ready=()=>new Promise(requestAnimationFrame)
          const clock=()=>window.review.weather()
          const start=clock().time
          let event,age
          do{
            await ready()
            const {nature,time}=clock()
            if(time-start>35)return null
            if(kind==='drip'){
              if(nature.dripTime>start)event=nature.dripTime
            }else if(nature.lastLeaf?.[2]>start){
              const [x,z,t]=nature.lastLeaf
              event=t
              const dx=x>0?-.41:.41
              window.review.view([x+dx,.54,z+.76,Math.atan2(dx,.76),-.55,42])
            }
          }while(!event)
          do{await ready();age=clock().time-event}while(age<(kind==='drip'?.148:.31))
          return {...clock(),age,png:document.querySelector('main canvas').toDataURL().split(',')[1]}
        }""",kind)
        assert shot,kind+' timed out'
        (out/(kind+'-impact.png')).write_bytes(base64.b64decode(shot.pop('png')))
        result.setdefault('impacts',{})[kind]=shot
    def record():
        (out/'report.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf-8')
    try:
        base='http://127.0.0.1:5173/'
        if '--url' in sys.argv:
            base=sys.argv[sys.argv.index('--url')+1].rstrip('/')+'/'
        result['url']=base
        page.goto(base+'?review',timeout=80000)
        page.wait_for_function("window.review || window.sceneError",timeout=120000)
        assert not page.evaluate("window.sceneError"),page.evaluate("window.sceneError")
        result['loaded']=page.evaluate("window.review.loaded")
        release='--release' in sys.argv
        if release:
            result['readyMs']=page.evaluate('review.readyMs')
            result['startMetrics']=page.evaluate('review.metrics()')
        if '--audio' in sys.argv:
            page.mouse.click(420,360)
            page.wait_for_function("review.audio().state==='running'")
            result['audioStart']=page.evaluate("review.audio()")
        all_views=["opening","inn","brazier","gate","street","embers","rear-east","rear-west","flag","sun","alley","tea"]+['elm','roots','leaves']
        all_views+=['autumn','drips','tallow','shutters','eaves']
        all_views+=['notice','shop','luggage','coins','wine','water']
        all_views+=['tower','arch','rings','masonry','lane','skyline']
        indexes=[15,16,17,0,3,5,9] if '--nature' in sys.argv else [12,13,14,3,0,5] if '--tree' in sys.argv else range(len(all_views))
        details=[
            ('opening',0),('tea',[-1.33,1.21,-2.88,1.36,-.32,43]),
            ('glaze',[-1.47,1.067,-3.02,1.34,-.275,34]),
            ('basket',[-1.13,.78,-4.61,1.15,-.393,50]),
            ('embers',5),('verge',[2.45,.63,-.58,-.773,-.43,55]),
            ('plaster',[2.68,1.59,.39,-1.00,.053,54]),
            ('window',[2.68,1.59,1.67,-1.57,.053,54]),
            ('shutters',18),
            ('eaves',19),
            ('roots',13),('leaves',14),('autumn',15),('gate',3),
            ('paving',[.72,.54,-6.8,.04,-.39,52]),('drips',16),('sun',9)
        ]
        jobs=details if '--detail' in sys.argv else [(all_views[n],n) for n in indexes]
        if '--story' in sys.argv:
            jobs=[(all_views[i],i) for i in (0,20,21,22,23,24,25,2,5,9,15)]
        if '--cinema' in sys.argv:
            jobs=[(all_views[i],i) for i in (0,4,5,15,14,3,11,9)]
            jobs.append(('reflections',[.28,.73,-1.47,-.39,-.31,48]))
        if '--heritage' in sys.argv:
            jobs=[(all_views[i],i) for i in (0,26,27,28,29,30,31,19,10,3,15,5)]
            jobs.extend([
                ('lane-north',[3.46,1.47,-27.32,-2.31,.012,64]),
                ('lane-south',[2.82,1.38,-24.21,-.91,.11,65]),
                ('return',[.88,1.49,-23.09,-3.12,.17,62]),
            ])
        if '--budget' in sys.argv:
            jobs=[('opening',0),('embers',5),('autumn',15),('shutters',18),('eaves',19)]
        # Warm the shaders, environment and representative cameras before
        # collecting the first timed sample. Do not change simulation time.
        if release or any(option in sys.argv for option in ('--budget','--detail','--story','--cinema','--heritage')):
            for target in (0,5,15,0):
                page.evaluate('i=>window.review.view(i)',target)
                page.wait_for_timeout(850)
        for name,i in jobs:
            page.evaluate("i=>window.review.view(i)",i)
            page.wait_for_timeout(800 if release else (1600 if polish else (1150 if isinstance(i,int) and i<6 else 480)))
            paired=(i in (15,16,17) and '--nature' in sys.argv) or (i in (12,14) and '--tree' in sys.argv) or (i==0 and '--wind' in sys.argv)
            if i==20 and '--story' in sys.argv and '--wind' in sys.argv:
                paired=True
            if paired:
                capture_pair(name)
                record()
                page.wait_for_timeout(1200)
            n=i if isinstance(i,int) else 20
            duration={0:4150,2:4100,3:4100,5:6200,9:4100}.get(n,2250) if polish else (2650 if n<6 else 1250)
            if release:
                duration=6200 if n in (0,5,15) else 3100 if n in (3,4,26,30) else 1300
            data=sample(4200 if n>=12 and polish and not release else duration)
            if release:
                data['metrics']=page.evaluate('review.metrics()')
            data['name']=name
            print(data,flush=True)
            result['views'].append(data)
            if '--nature' in sys.argv and i in (15,16):
                impact('drip' if i==16 else 'leaf')
            if not paired:
                page.screenshot(path=str(out/(name+'.png')),timeout=60000)
            record()
        if '--tree' in sys.argv:
            page.evaluate('window.review.view(13)')
            page.keyboard.down('w')
            page.wait_for_timeout(1650)
            page.keyboard.up('w')
            result['elmLimit']=page.evaluate('window.review.pose()')
            x,_,z=result['elmLimit'][:3]
            result['elmClearance']=((x+3.49)**2+(z+26.36)**2)**.5
            assert result['elmClearance']>=.629
        if '--story' in sys.argv:
            result['exitDistances']={}
            for i in range(20,26):
                page.evaluate('i=>window.review.view(i)',i)
                x,_,z=page.evaluate('window.review.pose()')[:3]
                page.keyboard.down('s')
                page.wait_for_timeout(260)
                page.keyboard.up('s')
                xx,_,zz=page.evaluate('window.review.pose()')[:3]
                distance=((xx-x)**2+(zz-z)**2)**.5
                result['exitDistances'][all_views[i]]=round(distance,3)
                assert distance>.05,all_views[i]+' is blocked'
        page.keyboard.press('h')
        page.locator('#home').click()
        page.keyboard.down('w')
        page.wait_for_timeout(520)
        page.keyboard.up('w')
        result['moved']=page.evaluate('window.review.pose()')
        page.mouse.move(660,385)
        page.mouse.down()
        page.mouse.move(880,417,steps=4)
        page.mouse.up()
        result['dragged']=page.evaluate('window.review.pose()')
        page.locator('#home').click()
        result['reset']=page.evaluate('window.review.pose()')
        if '--audio' in sys.argv:
            result['beforeTour']=page.evaluate('review.audio()')
        page.locator('#tour').click()
        page.wait_for_timeout(80)
        result['tour']=page.evaluate('window.review.pose()')
        if '--brief' not in sys.argv:
            result['moving']=sample(14900)
            page.wait_for_timeout(420)
            result['tourEnd']=page.evaluate('window.review.pose()')
            if '--audio' in sys.argv:
                after=result['afterTour']=page.evaluate('review.audio()')
                assert after['state']=='running'
                for surface in ('stone','mud','water'):
                    assert result['beforeTour']['events'][surface]==after['events'][surface]
            if release or '--cinema' in sys.argv or '--heritage' in sys.argv:
                assert result['moving']['maxFocus']>.98
                assert not any(v['maxFocus'] for v in result['views'])
                assert page.evaluate('window.review.focus.x')==0
                assert not result['tourEnd'][-1]
        page.locator('#home').click()
        if '--brief' not in sys.argv:
            page.keyboard.down('a')
            page.wait_for_timeout(2050)
            page.keyboard.up('a')
            result['leftLimit']=page.evaluate('window.review.pose()')
            page.keyboard.press('r')
            page.keyboard.down('d')
            page.wait_for_timeout(1090)
            page.keyboard.up('d')
            page.keyboard.down('w')
            page.wait_for_timeout(1790)
            page.keyboard.up('w')
            result['brazierLimit']=page.evaluate('window.review.pose()')
            page.keyboard.press('r')
        if release:
            page.locator('#tour').click()
            page.wait_for_timeout(1250)
            assert page.evaluate('review.pose().at(-1) && review.focus.x>0')
            page.mouse.move(550,350)
            page.mouse.down()
            page.mouse.move(710,410,steps=3)
            page.mouse.up()
            result['takeover']=page.evaluate('[review.pose(),review.focus.toArray()]')
            assert not result['takeover'][0][-1] and result['takeover'][1][0]==0
            page.keyboard.press('r')
            page.wait_for_timeout(300)
            result['finalMetrics']=page.evaluate('review.metrics()')
        result['endWeather']=page.evaluate("window.review.weather()")
        page.locator('#hide').click()
        result['hidden']=not page.locator('nav').is_visible()
        if release or '--cinema' in sys.argv or '--heritage' in sys.argv:
            assert not [msg for msg in notes if msg[0]!='warning'],notes
            assert result['hidden'] and all(v['glError']==0 for v in result['views'])
            assert not result.get('moving',{}).get('glError',0)
        print(str(result)[-800:],flush=True)
    finally:
        record()
        browser.close()
