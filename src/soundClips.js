// Original mono sources. Bake noise, resonances and transients once per visit.
// Loop gains are specified in RMS, one-shot gains in peak amplitude.
import {randomSequence} from './tree.js'

const hz=24000, tau=2*Math.PI
const {exp,sin,abs,max}=Math
function decay(t,a,b){
  return t>0?(1-exp(-t/a))*exp(-t/b):0
}

export function makeClips(context){
  const random=randomSequence(0x6a1272)
  const noise=()=>random(-1,1)
  function band(lo,hi){
    const a=1-exp(-tau*lo/hz),b=1-exp(-tau*hi/hz)
    let low=0,high=0,mid=0
    return x=>{
      high+=b*(x-high)
      mid+=b*(high-mid)
      low+=a*(mid-low)
      return mid-low
    }
  }
  function render(seconds,sample,loop=false){
    const n=Math.round(seconds*hz),fade=loop?hz/4:0
    const buf=context.createBuffer(1,n,hz),out=buf.getChannelData(0)
    for(let i=0;i<n+fade;i++){
      const y=sample(i/hz)
      if(i<n)out[i]=y
      else{
        const j=i-n,w=j/fade
        out[j]=Math.sqrt(w)*out[j]+Math.sqrt(1-w)*y
      }
    }
    let energy=0,peak=0
    for(let i=0;i<n;i++){
      if(!loop)out[i]*=Math.min(1,(n-i-1)/420)
      energy+=out[i]**2
      peak=max(peak,abs(out[i]))
    }
    const scale=1/(loop?Math.sqrt(energy/n)*6:peak)
    for(let i=0;i<n;i++)out[i]*=scale
    return buf
  }

  // Two different lengths keep the low eddies and the higher air from locking.
  function bed(length,lo,hi,detail,rate){
    const body=band(lo,hi),finest=band(hi,detail),billow=band(.4,rate)
    return render(length,()=>{
      const swells=Math.min(2,abs(billow(noise()))*Math.sqrt(hz/rate))
      return body(noise())+finest(noise())*(.038+.12*swells)
    },true)
  }
  function leaves(){
    const hiss=band(890,5400),ruffle=band(220,1220),flutter=band(6,57)
    const sway=band(.7,5)
    let edge=0
    return render(4.17,()=>{
      if(random()<.0016)edge=random(.18,1.2)
      edge*=.994
      const cluster=.44+19*abs(sway(noise()))
      return ruffle(noise())*.56+hiss(noise())*cluster*(.08+edge+13*abs(flutter(noise())))
    },true)
  }
  function flap(){
    const fold=band(64,340),fibre=band(370,2950),gap=random(.065,.14)
    return render(.52,t=>{
      const wave=decay(t,.024,.076)+.74*decay(t-gap,.006,.06)
      return wave*(fold(noise())+.22*fibre(noise()))+.16*fibre(noise())*decay(t-gap*1.31,.002,.018)
    })
  }
  function ember(){
    const snap=band(680,8500),wood=band(115,1350),gap=random(.012,.056)
    return render(.19,t=>{
      const sharp=decay(t,.00018,.0036)+.39*decay(t-gap,.0002,.0044)
      return snap(noise())*sharp+wood(noise())*decay(t,.0006,.024)
    })
  }
  function drip(){
    const splash=band(660,7700),tap=band(230,1670),f=random(630,1120)
    return render(.215,t=>{
      const bubble=sin(tau*f*(t+3.1*t*t))*decay(t-.004,.0017,.018)
      const spray=decay(t,.0006,.016)+.16*decay(t-.035,.002,.021)
      return .27*bubble+.61*tap(noise())*decay(t,.0007,.023)+.28*splash(noise())*spray
    })
  }
  function step(type){
    const mud=type==='mud',wet=type==='water'
    const heel=band(44,mud?160:235),sole=band(200,mud?570:1520)
    const grit=band(930,mud?2500:5400),toe=random(.066,.098)
    const f=random(91,133)
    let grains=0,phase=0,pitch=0
    return render(.44,t=>{
      const weight=decay(t,mud?.016:.003,.028)+.53*decay(t-toe,.009,.041)
      const press=decay(t,.027,.067)+.63*decay(t-toe,.024,.069)
      if(random()<(wet?.004:.002)){
        grains=random(.24,1)
        pitch=random(380,1270)
      }
      grains*=wet?.993:.976
      phase+=tau*pitch/hz
      const crust=grit(noise())*(.13+grains)*press
      const scuff=sole(noise())*(mud?press*.43:weight*.29)
      const spray=decay(t-.019,.012,.031)+.45*decay(t-toe-.042,.006,.032)
      const splash=wet?spray*(.12*grit(noise())+.21*grains*sin(phase)):0
      const thud=.11*sin(tau*(f*t+.69*(1-exp(-58*t))))*decay(t,.003,.024)
      return heel(noise())*weight*1.42+thud+scuff+crust*(mud?.67:.24)+splash
    })
  }
  const bank=fn=>Array.from({length:5},()=>fn())
  return {
    air:bed(6.71,84,395,1390,3),breeze:bed(5.19,128,610,1850,5),
    far:bed(8.43,36,106,212,1.4),fire:bed(3.62,130,570,3460,21),
    leaves:leaves(),flap:bank(flap),ember:bank(ember),drip:bank(drip),
    stone:bank(()=>step('stone')),mud:bank(()=>step('mud')),water:bank(()=>step('water'))
  }
}
