import {leaveChange} from './story.js'
import {wind} from './wind.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {verge} from './terrain.js'
import * as T from 'three'
import {group,mesh,rnd,beam,cylinder,lathe,box,ring,curve,patch} from './geometry.js'
import {painted} from './materials.js'
import {fireAndSmoke} from './smoke.js'

const tau=Math.PI*2
function createContact(scene){
  const map=painted(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'rgba(16,8,3,.94)')
    g.addColorStop(.48,'rgba(18,10,5,.63)')
    g.addColorStop(1,'rgba(13,7,3,0)')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  return (x,z,w,d,y=.045)=>{
    const o=mesh(scene,new T.PlaneGeometry(w,d),mat,x,y,z)
    o.rotation.x=-Math.PI/2
    o.layers.set(0)
  }
}
function woven(p,m,x,z,r=.32,h=.49,y=.002){
  const g=group(p,x,y,z)
  lathe(g,m.dark,0,0,0,[[0,.01],[r*.73,.01],[r*.965,h-.016],[r*.92,h-.017],[r*.65,.044],[0,.044]])
  for(let j=0;j<26;j++){
    const a=j*tau/26
    beam(g,m.rope,[r*.75*Math.cos(a),0,r*.75*Math.sin(a)],[r*Math.cos(a),h,r*Math.sin(a)],.012)
  }
  for(let i=0;i<19;i++){
    const y=h*(i+.35)/19
    const rr=r*(.76+.25*y/h)
    const geo=new T.TorusGeometry(rr,.013,5,104)
    const pos=geo.attributes.position
    for(let j=0;j<pos.count;j++){
      const a=Math.atan2(pos.getY(j),pos.getX(j))
      const f=1+(.012+.0023*Math.sin(a*7+i*11))/rr*Math.cos(a*13+i*Math.PI)
      pos.setXYZ(j,pos.getX(j)*f,pos.getY(j)*f,pos.getZ(j)*(.78+.14*Math.cos(4*a+i*3))+.004*Math.cos(a*6+i*.27))
    }
    geo.computeVertexNormals()
    mesh(g,geo,i%3?m.rope:m.straw,0,y,0).rotation.x=Math.PI/2
  }
  for(let i=0;i<13;i++){
    const a=1.37*i,y=h*(.16+.8*((i*11)%17)/17),radius=r*(.76+.25*y/h)
    const x=radius*Math.cos(a),z=radius*Math.sin(a)
    beam(g,m.straw,[x,y,z],[x+.029*Math.cos(a)-.047*Math.sin(a),y+.022*Math.sin(i),z+.029*Math.sin(a)+.047*Math.cos(a)],.0036,.0006,4)
  }
  for(const y of [0,.031])ring(g,m.rope,0,h-y,0,r,.023,false,42)
  for(let j=0;j<12;j++){
    const a=j*tau/12
    const o=ring(g,m.straw,r*Math.sin(a),h-.014,r*Math.cos(a),.036,.007,true,10)
    o.rotation.y=Math.PI/2+a
  }
}
function stool(p,m,x,z,turned){
  const g=group(p,x,turned?.237:0,z,turned?-.42:.18)
  if(turned)g.rotation.z=1.56
  const w=turned?.48:1.48
  for(const side of [-1,1])for(const t of [-1,1])cylinder(g,m.tenon,side*(w/2-.096),.503,t*.104,.013,.006,.012,10)
  box(g,m.weather,0,.456,0,w,.097,.354,.035)
  for(const s of [-1,1]){
    for(const t of [-1,1])beam(g,m.wood,[s*(w/2-.042),-.01,t*.155],[s*(w/2-.096),.445,t*.104],.04,.052)
    beam(g,m.weather,[s*(w/2-.063),.174,-.15],[s*(w/2-.063),.174,.15],.024)
  }
  box(g,m.wood,0,.161,0,w-.103,.061,.068)
}
function table(root,m,contact){
  const g=group(root,-2.435,0,-3.14,-.12),heights=[]
  for(let i=0;i<5;i++){
    const y=.722+rnd(-.004,0)
    heights.push(y+.042)
    box(g,m.tabletop,0,y,(i-2)*.192,1.48,.084,.188,.022)
    for(const s of [-1,1])cylinder(g,m.tenon,s*.627,y+.041,(i-2)*.192,.011,.006,.011,10)
  }
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      box(g,m.wood,s*.632,.327,t*.387,.124,.745,.129)
      box(g,m.dark,s*.632,.08,t*.387,.144,.09,.143)
      cylinder(g,m.tenon,s*.632,.612,t*.411,.018,.019,.016).rotation.x=Math.PI/2
    }
    box(g,m.wood,s*.634,.215,0,.095,.091,.853)
    box(g,m.wood,0,.612,s*.369,1.51,.132,.08)
  }
  box(g,m.wood,0,.243,0,1.38,.077,.09)
  const pot=group(g,.068,.765,-.044,.67)
  lathe(pot,m.jar,0,0,0,[[0,0],[.117,0],[.118,.012],[.141,.021],[.168,.059],[.182,.104],[.182,.141],[.169,.182],[.143,.208],[.103,.234],[.093,.257],[.101,.264],[.097,.269],[0,.268]],56)
  ring(pot,m.rope,0,.25,0,.103,.009)
  lathe(pot,m.jar,0,.264,0,[[.01,0],[.112,0],[.09,.016],[.032,.034],[.014,.049],[.029,.061],[.016,.079],[0,.079]])
  curve(pot,m.rope,[[-.135,.206,0],[-.143,.354,0],[-.105,.423,0],[0,.452,0],[.108,.423,0],[.143,.354,0],[.135,.209,0]],.016,22)
  for(let i=-4;i<=4;i++)ring(pot,m.wood,i*.022,.454-i*i*.0015,0,.016,.004,true,10).rotation.y=Math.PI/2
  // Hollow thrown spout and a rolled lip, with the mouth facing the street.
  const spout=group(pot,.103,.102,0)
  spout.rotation.z=-.842
  lathe(spout,m.jar,0,0,0,[[.068,0],[.062,.038],[.044,.11],[.029,.169],[.026,.218],
    [.03,.226],[.029,.231],[.022,.231],[.019,.224],[.018,.176],[.026,.122]],40)
  cylinder(spout,m.shadow,0,.157,0,.022,.003,.022,28)
  for(let j=0;j<3;j++)ring(pot,m.jar,0,.162+j*.006,0,.179-.002*j,.002,false,56)
  for(const [x,z] of [[.35,-.211],[.557,-.283],[.467,.045],[-.367,.116]]){
    const cup=lathe(g,m.bowl,x,.765,z,[[.04,0],[.057,.012],[.073,.038],[.084,.079],[.081,.089],[.073,.087],[.061,.046],[.034,.022],[0,.02]],64)
    const lip=ring(g,m.bowl,x,.852,z,.079,.0035,false,44)
    // Keep the rolled lip and thrown wall together at the chipped rim.
    for(const part of [cup,lip]){
      if(part===lip)part.geometry=part.geometry.clone()
      const p=part.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        const a=Math.atan2(part===lip?-p.getY(i):p.getZ(i),p.getX(i))
        const chip=Math.pow(Math.max(0,Math.cos(a-x*13.8)),108)
        const d=.0012*Math.sin(4*a+37*z)-.005*chip
        if(part===lip)p.setZ(i,p.getZ(i)+d)
        else if(p.getY(i)>.068)p.setY(i,p.getY(i)+d)
      }
      part.geometry.computeVertexNormals()
    }
    const h=.053+.017*Math.sin(x*17),r=h<.046?.034+.027*(h-.022)/.024:.061+.012*(h-.046)/.041
    lathe(g,m.tea,x,.765+h,z,[[r,.002],[r-.002,0],[0,0]],48)
  }
  leaveChange(g,m,heights)
  contact(-2.42,-3.14,3,1.67)
  contact(-2.354,-3.17,.562,.39,.769)
  stool(root,m,-2.69,-1.91,false)
  stool(root,m,-1.333,-3.55,true)
  contact(-1.33,-3.55,.94,.78)
  woven(root,m,-2.047,-5.045,.347,.556)
  contact(-2.047,-5.045,1.016,.88)
}
function drapery(scene,root,m){
  const raw=m.cloth.map.image
  function textile(flag){
    const map=painted(768,1152,(c,w,h)=>{
      c.drawImage(raw,0,0,w,h)
      if(flag){
        c.textAlign='center';c.textBaseline='middle'
        c.fillStyle='#191711';c.font='bold 696px DFKai-SB, BiauKai, KaiTi, serif'
        c.save();c.translate(377,564);c.rotate(-.045);c.scale(.908,1.03);c.fillText('酒',0,0);c.restore()
        c.strokeStyle='#5a3720';c.lineWidth=6;c.strokeRect(25,20,w-50,h-63)
        for(let i=0;i<12500;i++){
          c.fillStyle='rgba(185,139,91,.34)';c.fillRect(rnd(0,w),rnd(0,h),rnd(1,3),rnd(1,6))
        }
      }
      c.globalCompositeOperation='destination-out'
      c.fillStyle='black'
      for(let i=0;i<w;i++){
        const edge=58+31*Math.sin(i*.021)+rnd(-21,18)+14*Math.sin(i*.116)+28*Math.sin(i*.061)
        c.fillRect(i,h-edge,1,260)
        if(i%7===0)c.fillRect(i,h-edge-rnd(0,112),rnd(1,4),292)
      }
      for(let i=0;i<235;i++){
        const x=rnd(0,w),y=rnd(.873,1)*h
        c.beginPath();c.ellipse(x,y,rnd(1,13),rnd(1,32),rnd(-1,1),0,tau);c.fill()
      }
      for(let i=0;i<1800;i++){
        const x=rnd(0,w)
        c.fillRect(x,rnd(0,h),rnd(1,5),rnd(1,8))
        c.fillRect(rnd()>.5?w-rnd(1,14):0,i,rnd(3,11),2)
      }
    })
    const mat=m.cloth.clone()
    mat.map=map;mat.alphaTest=.46;mat.color.set(flag?0xffefdf:0xd7c7af)
    mat.alphaToCoverage=true
    mat.normalScale.setScalar(flag?.34:.58)
    return mat
  }
  beam(root,m.weather,[-4.33,5.09,-6.75],[-1.97,5.09,-6.75],.048)
  beam(root,m.wood,[-4.33,3.76,-6.75],[-2.93,5.09,-6.75],.046)
  for(let x of [-3.01,-2.6,-2.21])beam(root,m.rope,[x,5.16,-6.75],[x,4.91,-6.75],.014)
  const geo=patch(26,39,(u,v)=>[(u-.5)*.882,1.82*(v-1)-.057*Math.sin(u*Math.PI),.046*Math.sin(12*u+v*.87)])
  const banner=mesh(scene,geo,textile(true),-2.605,4.993,-6.75)
  banner.name="wine-banner"
  const pos=geo.attributes.position,base=pos.array.slice()
  const flap=t=>{
    const {x:wx,z:wz,gust,travel}=wind
    const bias=.047+.21*gust
    for(let j=0;j<pos.count;j++){
      const k=3*j,x=base[k],y=base[k+1]
      const free=geo.attributes.uv.getY(j)
      const h=1-free
      const wave=Math.sin(travel*3.42-h*5.6+x*3.9)+.36*Math.sin(t*5.71-h*7.+x*8.4)
      const bend=h*h*(bias+(.028+.068*gust)*wave)
      pos.setXYZ(j,x+wx*bend,y+.17*Math.abs(bend)*h,base[k+2]+wz*bend+h*.054*wave)
    }
    pos.needsUpdate=true;geo.computeVertexNormals()
  }
  const canvas=textile(false)
  const edge=(u,v)=>[-2.924-v*1.36,2.73+v*.59-.1*Math.sin(u*Math.PI)-.16*Math.sin(v*Math.PI)+.024*Math.cos(u*31),-3.18-u*2.72]
  const canopy=mesh(scene,patch(47,18,edge),canvas)
  const hem=mesh(scene,patch(68,9,(u,v)=>{
    const [x,y,z]=edge(u,0)
    return [x+.033*Math.sin(44*u),y-(1-v)*(.287+.088*Math.cos(u*12)),z]
  }),canvas)
  for(const u of [0,1]){
    const [x,y,z]=edge(u,0)
    beam(root,m.wood,[x,y,z],[-4.37,.47,z+.062],.052)
    beam(root,m.weather,[x,y,z],edge(u,1),.044)
    for(let k=0;k<4;k++)ring(root,m.rope,x,y-.044*k,z,.059,.013)
  }
  cylinder(root,m.weather,-3.386,1.47,-4.152,.114,3.012,.092,14)
  for(let j=0;j<4;j++)ring(root,m.rope,-3.386,2.668+j*.032,-4.152,.12,.014)
  beam(root,m.wood,edge(0,0),edge(1,0),.042)
  const loose=new T.Group()
  for(let j=0;j<97;j++){
    const [x,y,z]=edge(rnd(),0)
    beam(loose,m.rope,[x,y-.11,z],[x+rnd(-.016,.016),y-rnd(.23,.59),z],.005,.001,4)
  }
  // Keep all the original fibres and animate them in a single draw.
  loose.updateMatrixWorld(true)
  const threads=mesh(scene,mergeGeometries(loose.children.map(o=>
    o.geometry.clone().applyMatrix4(o.matrixWorld))),m.rope)
  threads.layers.set(1);threads.castShadow=false
  const parts=[canopy,hem,threads].map(({geometry:g},part)=>{
    const {position:p,uv}=g.attributes
    const rest=p.array.slice(),weight=new Float32Array(p.count)
    for(let i=0;i<p.count;i++){
      if(part===0)weight[i]=Math.sin(Math.PI*uv.getX(i))*Math.sin(Math.PI*uv.getY(i))
      if(part===1)weight[i]=1-uv.getY(i)
      if(part===2){
        const u=T.MathUtils.clamp((-3.18-p.getZ(i))/2.72,0,1)
        weight[i]=T.MathUtils.clamp((edge(u,0)[1]-p.getY(i))/.39,0,1.38)
      }
    }
    return t=>{
      for(let i=0;i<p.count;i++){
        const k=3*i,x=rest[k],y=rest[k+1],z=rest[k+2]
        const roll=Math.sin(3.8*z-3.36*wind.travel)+.31*Math.sin(7.4*z-5.66*t)
        const lift=weight[i]*(.015+.053*wind.gust)*(1.+.49*roll)
        p.setXYZ(i,x+lift*wind.x*(part===0?.23:1.),y+lift*(part===0?1.:.28),z+lift*wind.z*.54)
      }
      p.needsUpdate=true
      if(part!==2)g.computeVertexNormals()
    }
  })
  return {banner,hem:edge(.5,0),update(t){flap(t);for(const move of parts)move(t)}}
}
function roadside(root,m,contact,elevation,porch){
  const rack=group(root,3.92,0,-5.29,-Math.PI/2)
  for(const s of [-1,1]){
    box(rack,m.wood,s*.907,.73,0,.081,1.56,.088)
    box(rack,m.wood,s*.907,.072,0,.118,.108,.74)
    beam(rack,m.wood,[s*.907,.07,.31],[s*.907,.75,0],.035)
  }
  for(const y of [.32,1.236])box(rack,m.weather,0,y,.113,2.12,.102,.076)
  for(let i=0;i<7;i++){
    const prop=group(rack,(i-3)*.238,.013,.108)
    prop.rotation.x=rnd(-.126,-.06);prop.rotation.z=rnd(-.04,.04)
    const h=rnd(2.23,2.51)
    cylinder(prop,m.wood,0,h/2,0,.033,h,.03)
    cylinder(prop,m.iron,0,h-.08,0,.042,.186,.037)
    cylinder(prop,m.edge,0,h+.148,0,.071,.315,.002,4)
    for(let j=0;j<3;j++)ring(prop,m.rope,0,h-.182-.023*j,0,.035,.009)
  }
  contact(3.8,-5.25,1.44,2.59)
  for(const [x,z] of [[-2.82,-12.4],[2.84,-14.22],[-2.9,-17.8],[2.86,-19.6]]){
    const g=group(root,x,.01,z,x<0?.4:-.4)
    for(let j=0;j<4;j++){
      const xx=(j-1.5)*.494
      for(const s of [-1,1]){
        beam(g,m.weather,[xx,0,-s*.522],[xx,1.29,s*.502],.079,.064)
        beam(g,m.rope,[xx,1.29,s*.502],[xx,1.53,s*.699],.065,.003)
      }
      for(let k=0;k<4;k++)ring(g,m.rope,xx,.61+k*.038,0,.146,.024)
    }
    beam(g,m.wood,[-1.15,.644,0],[1.15,.644,0],.103)
    contact(x,z,2.86,1.89)
  }
  // Paired offsets down each side of the street, clear of posts, luggage,
  // tree beds and the timber frames. Keep the same two random draws per item.
  const bays=[[8.36,8.46],[10.31,10.65],[13.57,12.28],[14.4,15.46],
    [16.46,16.54],[19.03,18.29],[20.7,20.85],[22.94,22.93]]
  for(let j=0;j<2*bays.length;j++){
    const side=j%2,offset=rnd(),z=-bays[Math.floor(j/2)][side]+rnd(-.06,.06)
    const basket=j%5===1
    const onDeck=!side && z>porch.min.z+.25 && z<porch.max.z-.25
    // The widest jar radius is .225 m. Leave the full belly behind the
    // rounded lip. On the dirt keep even the basket rim clear of the steps.
    const x=onDeck?porch.max.x-.27-offset*.05:(side?1:-1)*(3.54+offset*.06)
    const y=onDeck?porch.max.y:elevation(x,z)
    if(basket)woven(root,m,x,z,.23,.335,y+.007)
    else lathe(root,j%3?m.jar:m.bowl,x,y,z,[[0,0],[.105,0],[.163,.03],[.225,.279],[.215,.396],[.149,.494],[.129,.525],[.149,.564],[.125,.58],[.102,.523],[.08,.32]],32)
    if(onDeck)contact(x,z,.53,.55,y+.001)
    else contact(x,z,.68,.64,.002)
  }
}
export function props(scene,root,m,elevation,porch){
  const contact=createContact(scene)
  table(root,m,contact)
  const cloth=drapery(scene,root,m)
  roadside(root,m,contact,elevation,porch)
  verge(root,m,elevation)
  const burn=fireAndSmoke(scene,root,m,contact)
  return {prepare:burn.prepare,fire:burn.fire,cloth,update(t){cloth.update(t);burn.update(t)}}
}
