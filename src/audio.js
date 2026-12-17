import {Vector3} from 'three'
import {elmSite,tallowSite,randomSequence} from './tree.js'
import {wind} from './wind.js'
import {makeClips} from './soundClips.js'

function mix(context,camera,street,{fire,cloth}){
  const clips=makeClips(context)
  const random=randomSequence(0x647917)
  const counts={stone:0,water:0,mud:0,drip:0,ember:0,flag:0,canopy:0}
  const bus=context.createGain(),output=context.createGain()
  output.gain.value=0
  const limiter=context.createDynamicsCompressor()
  limiter.threshold.value=-10
  limiter.knee.value=9
  limiter.ratio.value=6
  limiter.attack.value=.003
  limiter.release.value=.18
  bus.connect(limiter).connect(output).connect(context.destination)
  // Two quiet, low-passed reflections from opposite sides of the street.
  // Diffuse wind bypasses the sends. No feedback tail on mute or tab switch.
  const direct=context.createGain()
  direct.connect(bus)
  for(const [pan,time] of [[-.68,.033],[.59,.057]]){
    const delay=context.createDelay(.1),wall=context.createBiquadFilter()
    const gain=context.createGain(),side=context.createStereoPanner()
    delay.delayTime.value=time
    wall.frequency.value=1850
    gain.gain.value=.105
    side.pan.value=pan
    direct.connect(delay).connect(wall).connect(gain).connect(side).connect(bus)
  }
  function point(x,y,z,ref=1,rolloff=1){
    const p=context.createPanner()
    p.panningModel='equalpower'
    p.distanceModel='inverse'
    p.refDistance=ref
    p.rolloffFactor=rolloff
    p.positionX.value=x
    p.positionY.value=y
    p.positionZ.value=z
    p.connect(direct)
    return p
  }
  function stereo(pan,target=bus){
    const p=context.createStereoPanner()
    p.pan.value=pan
    p.connect(target)
    return p
  }
  function play(buffer,target,level,rate,loop=false,temporary=false){
    const source=context.createBufferSource(),gain=context.createGain()
    source.buffer=buffer
    source.playbackRate.value=rate
    source.loop=loop
    gain.gain.value=level
    source.connect(gain).connect(target)
    if(!loop)source.onended=()=>{gain.disconnect();source.disconnect();if(temporary)target.disconnect()}
    source.start(0,loop?random(0,buffer.duration):0)
    return gain.gain
  }
  function bed(name,target,rate=1){
    const gain=play(clips[name],target,0,rate,true)
    return (rms,time=.09)=>gain.setTargetAtTime(6*rms,context.currentTime,time)
  }
  function hit(name,target,level,rate=1,bank=name){
    counts[name]++
    const buffers=clips[bank]
    play(buffers[Math.floor(random(0,buffers.length))],target,
      level*random(.71,1.05),rate*random(.87,1.14),false,name==='drip')
  }

  const air=bed('air',stereo(-.64)),breeze=bed('breeze',stereo(.66))
  const far=bed('far',point(-6,6,-34,10,.74))
  const elm=bed('leaves',point(elmSite.x,4,elmSite.z,2.8,1.58),.93)
  const tallow=bed('leaves',point(tallowSite.x,3.62,tallowSite.z,2.3,1.5),1.14)
  const bowl=point(...fire.position.toArray(),1,1.42)
  const embers=bed('fire',bowl)
  const flag=point(...cloth.banner.position.toArray(),2.4)
  const canopy=point(...cloth.hem,1.6)
  const feet=[stereo(-.16,direct),stereo(.16,direct)]
  const forward=new Vector3(),up=new Vector3()
  const listener=context.listener
  function follow(){
    const eye=camera.position
    forward.set(0,0,-1).applyQuaternion(camera.quaternion)
    up.set(0,1,0).applyQuaternion(camera.quaternion)
    listener.positionX.value=eye.x
    listener.positionY.value=eye.y
    listener.positionZ.value=eye.z
    listener.forwardX.value=forward.x
    listener.forwardY.value=forward.y
    listener.forwardZ.value=forward.z
    listener.upX.value=up.x
    listener.upY.value=up.y
    listener.upZ.value=up.z
  }
  let stride=.28,foot=0,nextPop=0,nextFlag=0,nextCanopy=0
  function update(distance){
    follow()
    const {gust:g,travel,time:t}=wind
    const eye=camera.position,now=context.currentTime
    const cross=forward.x*wind.z-forward.z*wind.x
    const flow=.012+.028*g*g
    air(flow*(1-.28*cross))
    breeze(.82*flow*(1+.28*cross))
    far(.027+.012*Math.sin(travel*.88),.4)
    elm((.009+.067*g*g)*(1+.17*Math.sin(3.8*travel)))
    tallow((.007+.054*g*g)*(1+.21*Math.cos(4.13*travel)))
    const heat=fire.intensity/4.46
    embers(.055*heat*heat,.032)
    if(now>=nextPop){
      nextPop=now+random(.036,.32)/heat
      if(eye.distanceToSquared(fire.position)<110)hit('ember',bowl,random(.035,.39)*heat)
    }
    if(g>.35&&t>=nextFlag){
      nextFlag=t+random(.25,1.09)/g
      if(eye.distanceToSquared(cloth.banner.position)<117)hit('flag',flag,.24*g,1.12,'flap')
    }
    if(g>.46&&t>=nextCanopy){
      nextCanopy=t+random(.51,1.76)/g
      if(Math.abs(eye.z-cloth.hem[2])<9)hit('canopy',canopy,.20*g,.77,'flap')
    }
    if(!distance){stride=.28;return}
    stride-=distance
    if(stride<=0){
      stride+=random(.84,.95)
      const surface=street.surface(eye.x,eye.z)
      hit(surface,feet[foot],surface==='mud'?.245:.31,foot?1.04:.97)
      foot=1-foot
    }
  }
  function drip(x,y,z){
    const eye=camera.position
    if((eye.x-x)**2+(eye.z-z)**2>49)return
    hit('drip',point(x,y,z,.96,1.8),.28)
  }
  return {update,drip,counts,volume(v){
    output.gain.setTargetAtTime(v,context.currentTime,.022)
  }}
}

// A single graph survives mute, tab changes and back/forward cache restores.
export function soundscape(camera,street,props,canvas){
  const key='xiangyang.sound.v1'
  const button=document.getElementById('sound'),slider=document.getElementById('volume')
  let context,graph,timer,muted=false,level=65,started=false,failed=false
  try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(saved?.level>0&&saved.level<=100)level=Number(saved.level)
    muted=saved?.muted===true
  }catch{/* Private browsing may disable storage. */}
  const enabled=()=>started&&!muted&&!document.hidden&&!failed
  const audible=()=>enabled()&&context?.state==='running'
  function display(){
    const label=failed?'瀏覽器無法播放音效':audible()?'靜音':'開啟音效'
    button.title=label+'（M）'
    button.setAttribute('aria-label',label)
    button.dataset.playing=String(!!audible())
    slider.value=muted?0:level
    slider.setAttribute('aria-valuetext',slider.value+'%')
  }
  function sync(){
    clearTimeout(timer)
    if(enabled()){
      if(!context){
        try{
          context=new AudioContext()
          context.onstatechange=display
          graph=mix(context,camera,street,props)
        }catch(err){
          failed=true
          button.disabled=slider.disabled=true
          context?.close()
          console.warn('無法建立街景音效',err)
          display()
          return
        }
      }
      if(context.state!=='running')context.resume().catch(display)
      graph.volume(level/100)
    }else if(graph){
      graph.volume(0)
      if(document.hidden)context.suspend()
      else timer=setTimeout(()=>context.suspend(),175)
    }
    display()
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify({level,muted}))}catch{/* Session only. */}
    started=true
    sync()
  }
  function activate(){
    if(!muted&&!audible()){started=true;sync()}
  }
  function toggle(){
    muted=!!audible()
    save()
  }
  button.onclick=toggle
  slider.oninput=()=>{
    muted=slider.valueAsNumber===0
    if(!muted)level=slider.valueAsNumber
    save()
  }
  canvas.addEventListener('pointerdown',activate)
  canvas.addEventListener('pointerup',activate)
  document.getElementById('tour').addEventListener('click',activate)
  document.getElementById('home').addEventListener('click',activate)
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
    if(e.code==='KeyM')toggle()
    if(['KeyW','KeyA','KeyS','KeyD','KeyR'].includes(e.code))activate()
  })
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('pageshow',sync)
  display()
  return {
    update(distance){if(audible())graph.update(distance)},
    drip(x,y,z){if(audible())graph.drip(x,y,z)},
    status:()=>({state:context?.state??'idle',level,muted,events:{...graph?.counts}})
  }
}
