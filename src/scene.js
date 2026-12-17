import {staticShadows} from './shadowCache.js'
import {streetStory} from './story.js'
import {understory} from './understory.js'
import {runoff} from './runoff.js'
import {leafFall} from './leafFall.js'
import {plantTrees} from './tree.js'
import {wind,dust} from './wind.js'
import * as T from 'three'
import {groundOcclusion} from './occlusion.js'
import {batch} from './geometry.js'
import {lighting,finish,reflections} from './lighting.js'
import {materials} from './materials.js'
import {ground} from './terrain.js'
import {architecture} from './architecture.js'
import {props} from './props.js'
import {controls} from './controls.js'
import {soundscape} from './audio.js'

async function init(){
  const query=new URLSearchParams(location.search)
  const review=query.has('review')
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(54,1,.046,125)
  camera.layers.enable(1)
  const renderer=new T.WebGLRenderer({powerPreference:'high-performance',alpha:false})
  renderer.info.autoReset=false
  document.querySelector('main').appendChild(renderer.domElement)
  const mirror=reflections()
  const {m,loaded}=await materials(mirror.uniforms,n=>{
    document.querySelector('#load small').textContent='載入材質　'+n+' / 23'
  })
  const sunlight=lighting(renderer,scene)
  const fixed=staticShadows(renderer,scene,sunlight)
  const model=new T.Group()
  const street=ground(scene,m)
  const {eaves,porch,finish:finishBuildings}=architecture(model,m)
  const animate=props(scene,model,m,street.elevation,porch)
  const {updateNotice,noticeEdge}=streetStory(scene,model,m,street,porch)
  // Apply new trim after seeded street placements, before the shadow bake.
  finishBuildings()
  batch(model,fixed)
  const trees=plantTrees(scene,m,street.elevation)
  mirror.uniforms.groundOcclusion={value:groundOcclusion(renderer,scene,street)}
  const updatePlants=understory(scene,street)
  const nature={landed:0,leafRipples:0,drips:0,flying:0}
  const sound=soundscape(camera,street,animate,renderer.domElement)
  const water=runoff(scene,street,mirror.uniforms,eaves,nature,sound.drip)
  const fall=leafFall(scene,street,trees.sources,water.strike,nature)
  dust(scene,sunlight)
  const guide=controls(camera,renderer.domElement,review)
  if(!review){
    const shots={tea:11,fire:5,elm:12,roots:13,autumn:15,drips:16,window:18,eaves:19,
      notice:20,shop:21,luggage:22,coins:23,wine:24,water:25,
      tower:26,gate:27,rings:28,masonry:29,lane:30,skyline:31}
    for(const [name,id] of Object.entries(shots))if(query.has(name))guide.view(id)
  }
  const post=finish(renderer,scene,camera,sunlight,mirror.uniforms.impacts,guide.focus)
  function resize(){
    const w=innerWidth,h=innerHeight
    const d=Math.min(devicePixelRatio,Math.sqrt(2073600/(w*h)))
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(d)
    renderer.setSize(w,h)
    post.resize(renderer.domElement.width,renderer.domElement.height)
  }
  window.addEventListener('resize',resize)
  resize()
  let last=performance.now(),frame=0
  function draw(now){
    const dt=Math.min(.078,(now-last)/1000),t=now/1000
    last=now
    const distance=guide.tick(dt,now)
    wind.update(t)
    updateNotice(camera)
    trees.update(camera)
    updatePlants(camera)
    street.updateDetail(camera)
    sunlight.intensity=6.8*wind.light
    animate.update(t)
    sound.update(distance)
    animate.prepare()
    renderer.info.reset()
    fall(dt)
    water.draw(renderer,dt)
    renderer.shadowMap.needsUpdate=true
    mirror.draw(renderer,scene,camera,street,t)
    animate.prepare(renderer,camera)
    post.draw()
    frame++
    requestAnimationFrame(draw)
  }
  draw(performance.now())
  document.getElementById('load').hidden=true
  if(review)window.review={...guide,loaded,audio:sound.status,surface:street.surface,
    readyMs:Math.round(performance.now()),
    metrics(){
      const blade=name=>scene.getObjectByName(name+'-leaves').geometry.index.count/3
      const paving=street.children.filter(o=>o.name.startsWith('paving-and-earth-'))
      return {...renderer.info.memory,jsHeap:performance.memory?.usedJSHeapSize,
        bladeFaces:[blade('elm'),blade('tallow')],
        roadVisible:paving.filter(o=>o.visible).length,
        roadNear:paving.filter(o=>Number.isFinite(o.geometry.drawRange.count)).length}
    },
    weather:()=>({time:wind.time,gust:wind.gust,travel:wind.travel,direction:[wind.x,wind.z],
      focus:guide.focus.toArray(),sun:sunlight.intensity,cloudCover:wind.cloud,
      paperEdge:noticeEdge(),
      nature:{...nature},frame,pose:guide.pose()}),
    sample(ms){
    return new Promise(resolve=>{
      const start=performance.now(),f0=frame
      let maxDraws=0,maxTris=0,completed=0
      const gl=renderer.getContext(),checks=[]
      const intervals=[]
      let previous=start
      function read(){
        const timestamp=performance.now()
        intervals.push(timestamp-previous)
        previous=timestamp
        maxDraws=Math.max(maxDraws,renderer.info.render.calls)
        maxTris=Math.max(maxTris,renderer.info.render.triangles)
        while(checks.length && gl.getSyncParameter(checks[0],gl.SYNC_STATUS)===gl.SIGNALED){
          gl.deleteSync(checks.shift())
          completed++
        }
        checks.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0))
        const elapsed=performance.now()-start
        if(elapsed<ms)return requestAnimationFrame(read)
        checks.forEach(token=>gl.deleteSync(token))
        intervals.sort((a,b)=>a-b)
        const p95ms=+intervals[Math.floor(.95*intervals.length)].toFixed(2)
        resolve({p95ms,completed,completedPerSec:+(completed*1000/elapsed).toFixed(2),fps:+((frame-f0)*1000/elapsed).toFixed(2),frames:frame-f0,ms:Math.round(elapsed),
          maxDraws,maxTris,glError:renderer.getContext().getError(),pose:guide.pose()})
      }
      requestAnimationFrame(read)
    })
  }}
}
init().catch(err=>{
  window.sceneError=String(err)
  console.error(err)
  document.querySelector('#load small').textContent='街景載入失敗　'+String(err)
})
