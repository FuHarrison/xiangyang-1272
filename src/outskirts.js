import * as T from 'three'
import {group,mesh,patch,box,beam,cylinder} from './geometry.js'
import {randomSequence} from './tree.js'

// Seen from the existing walking limit. The old timber frame stays in place.
// The lattice, sill and plaster at the far end are the original courtyard bay.
export function sideCourt(g,m,w,h){
  const center=.92,half=.78
  const left=center-half,right=center+half
  for(const [a,b] of [[-w*.5,left],[right,w*.5]]){
    box(g,m.plaster,(a+b)*.5,h*.5-.075,-.45,b-a,h+.15,1.04,.038)
    box(g,m.base,(a+b)*.5,.18,.03,b-a,.53,.28,.03)
  }
  const entry=group(g,center,0,0)
  box(entry,m.dark,0,2.327,.018,1.65,.218,.271,.019)
  box(entry,m.wood,0,2.403,.136,1.84,.076,.137,.016)
  box(entry,m.plaster,0,2.58,-.47,1.64,.34,1,.021)
  box(entry,m.soffit,0,2.236,-.484,1.58,.045,1.12,.012)
  box(entry,m.hewn,0,.038,.12,1.63,.103,.46,.027)
  // The paving extends under the street edge. A second roof and return
  // walls close oblique sightlines through the opening.
  box(entry,m.base,0,-.1,-3,4.34,.169,5.93,.03)
  for(let k=0;k<12;k++){
    const z=-.277-.427*k
    const cut=.22*Math.cos(k*1.7)
    for(const [a,b] of [[-1.7,cut],[cut,1.72]])
      box(entry,m.hewn,(a+b)*.5,.008,z,b-a-.009,.078+.006*Math.sin(k),.42,.016)
  }
  for(const s of [-1,1]){
    box(entry,m.wood,.766*s,1.136,.075,.113,2.26,.242,.015)
    box(entry,m.base,.746*s,.164,.112,.198,.344,.328,.027)
    const x=s*1.596
    box(entry,m.plaster,x,1.62,-3.05,.186,3.35,4.69,.036)
    box(entry,m.base,x-s*.06,.265,-3.05,.242,.584,4.72,.026)
    for(let j=0;j<3;j++){
      const z=-1.16-j*1.78
      cylinder(entry,m.wood,x-s*.145,1.54,z,.085,3.07,.078)
      beam(entry,m.dark,[x-s*.148,2.16,z],[x-s*.499,2.64,z],.065)
    }
    box(entry,m.weather,x-s*.23,2.63,-3,.209,.172,4.66,.02)
    box(entry,m.slate,x-s*.32,2.86,-3,.89,.12,4.81,.032).rotation.z=s*.342
    // Mortised open door leaves, seen edge-on on either side.
    const door=group(entry,s*.69,0,.02,-s*.14)
    for(let i=0;i<5;i++)box(door,m.wood,0,1.132,-.093-i*.163,.077,2.122,.158,.011)
    for(const y of [.29,1.125,1.95])
      box(door,m.dark,-s*.051,y,-.42,.069,.093,.793,.012)
    for(const y of [.41,1.86])
      cylinder(door,m.iron,0,y,-.034,.045,.156,.046)
  }
  box(entry,m.dark,0,2.52,-4.868,3.21,.178,.225)
  box(entry,m.plaster,0,3.49,-5.419,3.3,1.78,.692,.028)
  box(entry,m.slate,0,2.873,-4.841,3.44,.12,1.23,.021).rotation.x=.341
  for(let j=-10;j<=10;j++)
    beam(entry,m.ceramic,[j*.16,2.697,-4.251],[j*.16,3.112,-5.41],.061,.053,9)
  // Slatted screen and an offset lower bench leave a strip of daylight.
  for(let i=0;i<8;i++)box(entry,m.weather,-1.28+.142*i,1.07,-3.962,.061,2.05,.068,.011)
  for(const y of [.24,1.68])box(entry,m.dark,-.78,y,-3.9,1.34,.064,.074)
  box(entry,m.weather,-.78,2.096,-3.962,1.257,.078,.123,.014)
  box(entry,m.weather,-.78,.08,-3.962,1.257,.073,.103,.012)
  box(entry,m.weather,.86,.51,-3.97,1.142,.085,.385,.016)
  for(const s of [-1,1])box(entry,m.wood,.86+s*.443,.26,-3.97,.097,.482,.267,.02)
}

// Background ridges are actual world geometry, lightened by distance.
// Lower the northern profile behind the gate to keep the solar disk clear.
function hills(root,layer){
  const segments=896,radius=61+layer*19
  const mat=new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide})
  mat.userData.noShadow=true
  const tint=new T.Color(layer?0xc49d8c:0x9c8180)
  const air=new T.Color(0xe6ae8b)
  const geo=patch(segments,6,(u,v)=>{
    const a=u*Math.PI*2
    const crest=.214+.03*layer+.089*T.MathUtils.smoothstep(-Math.cos(a),.76,.99)+.044*Math.sin(a*6+layer*18)+.016*Math.sin(a*17+3*layer)
      +.012*Math.cos(37*a+layer)+.005*Math.sin(a*98+layer*3)
      +.003*Math.sin(a*174+layer)+.0015*Math.cos(a*327-layer)
    const north=T.MathUtils.smoothstep(Math.cos(a),.46,.885)
    const height=1+radius*(crest-.138*north)
    const r=radius-3*(1-v)*Math.sin(13*a)
    return [Math.sin(a)*r,v*(height+3)-3,-7-Math.cos(a)*r]
  })
  const color=[]
  for(let i=0;i<geo.attributes.position.count;i++){
    const {normal,uv}=geo.attributes
    const haze=1.-uv.getY(i)
    tint.clone().lerp(air,.24+haze*.72).multiplyScalar(1+.075*normal.getX(i)).toArray(color,color.length)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  mesh(root,geo,mat)
}

// Simplified roof silhouettes beyond the last occupied bays. Never add them
// to the directional shadow map or they could darken the playable street.
export function skyline(root,m){
  hills(root,1)
  hills(root,0)
  const tile=new T.MeshLambertMaterial({map:m.slate.map,color:0x858384,side:T.DoubleSide})
  const lime=new T.MeshLambertMaterial({map:m.plaster.map,color:0xaa9181})
  const trim=new T.MeshLambertMaterial({map:m.wood.map,color:0x7e6052})
  for(const mat of [tile,lime,trim])mat.userData.noShadow=true
  const rand=randomSequence(8423)
  function house(x,z,angle,width,base,rise){
    const g=group(root,x,base,z,angle),span=width*.5
    box(g,lime,0,-base*.5,0,width-.98,base,3.262,.047)
    for(const s of [-1,1]){
      const face=group(g,0,0,0,s===1?0:Math.PI)
      function point(u,t){
        const v=2*u-1
        return [v*(span-.722*t),rise*t*(.65+.35*t)+.247*v**6*(1-.4*t),2.29*(1.-t)]
      }
      const runs=Math.floor(width/.29)
      mesh(face,patch(2*runs,3,(u,v)=>{
        const [x,y,z]=point(u,v)
        return [x,y+.041*(1.+Math.cos(2*runs*Math.PI*u))*.5+.003,z+.024,width*u,2*v]
      }),tile)
      for(let j=0;j<6;j++)beam(face,trim,point(j/6,0),point((j+1)/6,0),.086,.086,6)
      beam(g,tile,[s*(span-.723),rise+.078,0],[s*(span-.53),rise+.407,0],.141,.072,8)
      mesh(g,patch(6,4,(u,v)=>[s*(span-.722*v),rise*v*(.65+.35*v)+.247*(1-.4*v),2.29*(1.-v)*(2*u-1),u,v]),tile)
      for(let j=0;j<4;j++)box(face,trim,(j-1.5)*(width-1.48)/3,-.814,1.662,.112,1.78,.11)
      box(face,trim,0,-.253,1.695,width-.97,.23,.124)
    }
    beam(g,tile,[-span+.74,rise+.082,0],[span-.74,rise+.082,0],.113,.113)
  }
  house(-8.81,12.67,-.081,8.26,5.97,1.41)
  house(-1.36,14.26,.04,6.24,5.15,1.29)
  house(6.72,13.36,.118,8.94,6.19,1.67)
  for(let j=0;j<4;j++)house(j===3?14.1:11.4,-3.7-7.4*j,Math.PI*.5,7.1,rand(5.2,6.55),1.37)
  house(-11.4,-17.29,Math.PI*.5,9.23,5.74,1.55)
}
