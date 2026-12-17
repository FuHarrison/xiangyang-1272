"""Check the street enclosure using only opaque geometry, no sky or ground."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
with sync_playwright() as pw:
    br=pw.chromium.launch(channel="chromium", headless=True,args=['--enable-gpu','--use-angle=d3d11'])
    page=br.new_page(viewport={'width':960,'height':600})
    def diag(route):
        res=route.fetch()
        src=res.text()
        src=src.replace('requestAnimationFrame(draw)', 'window.diag = {T,renderer,camera,scene,street}',1)
        route.fulfill(response=res,body=src)
    page.route('**/src/scene.js*',diag)
    page.on('pageerror',lambda err:print(err))
    page.goto("http://127.0.0.1:5173/?review",wait_until="commit",timeout=60000)
    page.wait_for_function('window.diag || window.sceneError',timeout=90000)
    result=page.evaluate("""() => {
      const {T,renderer,scene,street}=window.diag
      street.visible=false
      scene.traverse(o=>{
        if(o.isMesh&&(o.material.transparent||o.material.isShaderMaterial))o.visible=false
      })
      scene.overrideMaterial=new T.MeshBasicMaterial({color:0xffffff,fog:false})
      scene.background=new T.Color(0)
      const W=384,H=12
      const target=new T.WebGLRenderTarget(W,H)
      renderer.setRenderTarget(target)
      const pixels=new Uint8Array(W*H*4)
      const camera=new T.PerspectiveCamera(3.72,W/H,.046,64)
      camera.layers.enable(1)
      const views=[]
      for(const [x,z] of [[0,0],[3.59,1.92],[-3.59,1.92],[2.76,-2.63],[-.61,-3.55],[0,-6.2],[0,-10.72],
        [-2.26,-15.96],[0,-19.72],[0,-23.68],[-3.52,-26],[3.48,-26],[0,-28.07]]){
        for(let i=0;i<4;i++){
          camera.position.set(x,1.34,z)
          camera.rotation.set(0,i*Math.PI/2,0,'YXZ')
          renderer.render(scene,camera)
          renderer.readRenderTargetPixels(target,0,0,W,H,pixels)
          let misses=0
          for(let k=0;k<pixels.length;k+=4)if(!pixels[k])misses++
          views.push({x,z,yaw:i*90,misses})
        }
      }
      return {viewCount:views.length,samples:W*H*views.length,openings:views.filter(v=>v.misses),gl:renderer.getContext().getError()}
    }""")
    print(result)
    if len(sys.argv)>1:
        out=Path('reviews')/('round-'+sys.argv[1])/'horizon-test.json'
        out.write_text(json.dumps(result,indent=2),encoding='utf-8')
    br.close()
