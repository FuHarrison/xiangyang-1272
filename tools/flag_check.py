"""Measure the same 651 tracked points per pose with stale versus live shadow maps.
Only Playwright sees the delayed updates in the first pass.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
with sync_playwright() as pw:
    br=pw.chromium.launch(channel="chromium", headless=True,args=['--enable-gpu','--use-angle=d3d11'])
    page=br.new_page(viewport={'width':960,'height':600})
    def diag(route):
        res=route.fetch()
        src=res.text()
        src=src.replace('renderer.shadowMap.needsUpdate=true','renderer.shadowMap.needsUpdate=window.liveShadow!==false || window.refresh')
        src=src.replace('requestAnimationFrame(draw)', 'window.diag = {renderer,camera,scene,draw,frame}',1)
        route.fulfill(response=res,body=src)
    page.route('**/src/scene.js*',diag)
    page.on('pageerror',lambda err:print(err))
    page.goto("http://127.0.0.1:5173/?review",wait_until="commit",timeout=60000)
    page.wait_for_function('window.diag || window.sceneError',timeout=90000)
    result=page.evaluate("""() => {
      const {camera,renderer,scene,draw}=window.diag
      const cloth=scene.children.find(o=>o.isMesh&&o.material.alphaTest>.4&&o.position.y>4.8)
      if(!cloth)return 'no cloth'
      const gl=renderer.getContext(), buf=new Uint8Array(200*250*4)
      const results=[]
      const median=a=>a.sort((x,y)=>x-y)[a.length>>1]
      const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
      for(const [x,z] of [[.12,-10.35],[.12,-3.15]]){
         camera.position.set(x,1.34,z)
         camera.lookAt(-2.605,4.04,-6.75)
         const pos=cloth.geometry.attributes.position
         const P=cloth.position.clone()
         const series=[]
         const t0=12
         for(const refresh of [false,true]){
           const values=[], updates=[]
           for(let i=0;i<111;i++){
              window.liveShadow=refresh
              window.refresh=i%11===0
              draw((t0+i/24)*1000)
              updates.push(window.refresh)
              gl.readPixels(380,175,200,250,gl.RGBA,gl.UNSIGNED_BYTE,buf)
              const samples=[]
              for(let row=4;row<=34;row++)for(let col=3;col<=23;col++){
                 P.fromBufferAttribute(pos,row*27+col).add(cloth.position).project(camera)
                 const u=Math.floor(P.x*480+100),v=Math.floor(P.y*300+125)
                 if(u<0||u>=200||v<0||v>=250)continue
                 let y=0
                 for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
                   const at=((v+j)*200+u+k)*4
                   y+=(buf[at]*.213+buf[at+1]*.715+buf[at+2]*.072)/9
                 }
                 samples.push(y)
              }
              values.push(samples)
           }
           series.push({updates,values})
           if(!refresh)draw((t0+6)*1000)
         }
         const [a,b]=series
         const delta=(u,v)=>mean(u.map((n,i)=>Math.abs(n-v[i])))
         const jumps=[],rest=[],test=[],diff=[]
         for(let i=1;i<a.values.length;i++){
           const score=delta(a.values[i],a.values[i-1])
           if(a.updates[i]){
             jumps.push(score);test.push(delta(b.values[i],b.values[i-1]))
           } else rest.push(score)
           diff.push(delta(a.values[i],b.values[i]))
         }
         results.push({x,z,samples:a.values[0].length,refreshFrames:jumps.length,deltaOnRefresh:mean(jumps),deltaOther:mean(rest),sameFramesFreshShadow:mean(test),worstSamePose:Math.max(...diff),meanSamePose:mean(diff),maxMeanBrightness:Math.max(...a.values.map(mean)),minMeanBrightness:Math.min(...a.values.map(mean)),gl:gl.getError()})
      }
      return results
    }""")
    print(result)
    if len(sys.argv)>1:
        out=Path('reviews')/('round-'+sys.argv[1])/'flag-test.json'
        out.write_text(json.dumps(result,indent=2),encoding='utf-8')
    br.close()
