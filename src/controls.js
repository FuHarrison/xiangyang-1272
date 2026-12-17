import {elmSite} from './tree.js'
import * as T from 'three'
import { V } from './geometry.js'

// x, eye level, z, yaw and pitch (radians), vertical field of view
const views=[
  [0,1.34,0,0,.084,54],
  [-.54,1.25,-.57,.572,.185,72],
  [1.13,1.25,-1.16,-.516,.04,62],
  [0,1.57,-16.84,-.025,.431,63],
  [0,1.34,-2.28,.68,-.828,59],
  [2.49,1.34,-3.04,0,-.353,62],
  [1,1.34,-.3,-2.53,.13,64],
  [-1,1.34,-.3,2.55,.13,64],
  [.12,1.34,-10.35,2.493,.55,54],
  [-.1,1.34,-5.15,0,.25,55],
  [1.91,1.34,-25.9,-1.19,.18,70],
  [-1.32,1.34,-2.87,1.34,-.33,54],
  [.74,1.47,-19.48,.38,.272,61],
  [-1.18,1.44,-24.02,.76,-.163,64],
  [-1.52,1.43,-25.12,.935,1.066,64],
  [-.63,1.41,-15.75,-.088,.267,64],
  [-2.55,.51,-6.19,.363,-.292,48],
  [.33,1.43,-18.95,-.674,.34,69],
  [-2.82,1.65,-.74,1.316,.148,61],
  [2.17,1.59,-1.64,-.91,.736,47],
  [2.52,1.59,-1.42,-1.29,.022,47],
  [-1.55,1.48,-7.22,1.335,-.033,57],
  [1.73,1.145,-8.66,-1.20,-.406,54],
  [-1.29,1.28,-2.86,1.42,-.495,48],
  [-1.8,1.17,-5.79,1.69,-.284,37],
  [2.275,1.38,-23.15,-1.11,-.595,42],
  [.11,1.65,-18.97,-.083,.789,37],
  [.29,1.49,-23.81,-.065,.235,69],
  [-.31,1.56,-27.55,-.569,.094,52],
  [1.77,1.57,-26.61,-.734,.361,63],
  [2.31,1.42,-25.54,-1.48,.088,68],
  [-.28,1.39,-6.18,-3.11,.18,58]
]
const solids=[
  [-3.41,-1.54,-3.75,-2.51],[-3.51,-1.82,-2.41,-1.46],
  [-1.79,-.86,-3.91,-3.10],[-2.43,-1.66,-5.44,-4.64],
  [2,2.98,-4.36,-3.35],[3.42,4.52,-6.46,-4.13],
  [-4.5,-2.94,-6.2,-2.48],[-4.6,-3.23,-25,-7.5],[3.22,4.6,-25,-7.5],
  [-4,-1.53,-13.44,-11.32],[1.53,4,-15.26,-13.13],
  [-4,-1.53,-18.86,-16.75],[1.53,4,-20.65,-18.54]
]
function free(x,z){
  if(Math.abs(x)>3.68 || z>2.08 || z< -28.14)return false
  if((x-elmSite.x)**2+(z-elmSite.z)**2 < elmSite.clearance**2)return false
  return !solids.some(([left,right,far,near])=> x>left-.18&&x<right+.18&&z>far-.18&&z<near+.18)
}
export function controls(camera,canvas,review){
  const el=id=>document.getElementById(id)
  const bar=document.querySelector('nav'),tour=el('tour')
  const keys=new Set()
  let pointer=null,start=null,hidden=review
  const focus=new T.Vector2(0,6)
  const route=new T.CatmullRomCurve3([V(0,1.34,0),V(.11,1.32,-1.35),V(-.41,1.3,-3.66),
    V(.21,1.47,-6.26),V(.62,1.52,-10.4),V(-.3,1.55,-15.1),V(0,1.61,-19.8)])
  const heading=new T.CatmullRomCurve3([V(0,.084,0),V(.33,.127,0),V(.11,.151,0),
    V(-.34,.12,0),V(-.06,.166,0),V(0,.318,0),V(-.025,.525,0)])
  function toggle(on){
    start=on?performance.now():null
    focus.set(0,6)
    keys.clear()
    tour.setAttribute('aria-pressed',String(on))
    tour.querySelector('span').textContent=on?'停止導覽':'電影導覽 · 15 秒'
  }
  function view(i){
    toggle(false)
    const [x,y,z,yaw,pitch,fov]=review&&Array.isArray(i)?i:views[i]
    camera.position.set(x,y,z)
    camera.rotation.set(pitch,yaw,0,'YXZ')
    camera.fov=fov
    camera.updateProjectionMatrix()
  }
  function ui(h){
    hidden=h;bar.hidden=h
    el('hint').hidden=h
    el('restore').hidden=!h||review
  }
  ui(review);view(0)
  setTimeout(()=>el('hint').style.opacity='0',7800)
  tour.onclick=()=>{if(start!==null)toggle(false);else {view(0);toggle(true)}}
  el('home').onclick=()=>view(0)
  el('hide').onclick=()=>ui(true)
  el('restore').onclick=()=>ui(false)
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.code==='KeyH'&&!e.repeat)ui(!hidden)
    if(e.code==='KeyR')view(0)
    if(e.code==='Escape'){ui(false);toggle(false)}
    if(['KeyA','KeyD','KeyW','KeyS'].includes(e.code)){
      if(start!==null)toggle(false)
      keys.add(e.code)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();pointer=null})
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    pointer=[e.clientX,e.clientY]
    if(start!==null)toggle(false)
  }
  canvas.onlostpointercapture=()=>{pointer=null}
  canvas.onpointermove=e=>{
    if(!pointer)return
    camera.rotation.y-=(e.clientX-pointer[0])*.0033
    camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-pointer[1])*.0033,-1.25,1.39)
    pointer=[e.clientX,e.clientY]
  }
  function tick(dt,now){
    if(start!==null){
      const t=Math.min(1,Math.max(0,(now-start)/15000))
      const f=t*t*(3-2*t),angle=heading.getPoint(f)
      focus.set(Math.sin(Math.PI*t)**2,T.MathUtils.lerp(4.3,13.,T.MathUtils.smoothstep(f,.17,.77)))
      camera.position.copy(route.getPoint(f))
      camera.rotation.set(angle.y,angle.x,0,'YXZ')
      if(t===1)toggle(false)
      return
    }
    if(!keys.size)return
    const v=V(Number(keys.has('KeyD'))-Number(keys.has('KeyA')),0,Number(keys.has('KeyS'))-Number(keys.has('KeyW')))
    v.normalize().multiplyScalar(dt*2.35).applyAxisAngle(V(0,1,0),camera.rotation.y)
    const pos=camera.position,{x,z}=pos
    if(free(pos.x+v.x,pos.z))pos.x+=v.x
    if(free(pos.x,pos.z+v.z))pos.z+=v.z
    return Math.hypot(pos.x-x,pos.z-z)
  }
  return {view,tick,focus,pose:()=>[...camera.position.toArray(),camera.rotation.y,camera.rotation.x,start!==null]}
}
