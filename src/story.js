import * as T from 'three'
import {group,mesh,box,cylinder,lathe,ring,beam,curve,patch} from './geometry.js'
import {painted} from './materials.js'
import {postNotice,closedSign} from './ephemera.js'
import {randomSequence} from './tree.js'

const {sin,cos,PI}=Math
const tau=PI*2

function fabric(m,color){
  const cloth=m.cloth.clone()
  cloth.color.set(color)
  cloth.displacementScale=.0015
  cloth.displacementBias=-.0008
  cloth.normalScale.setScalar(.49)
  cloth.roughness=.96
  return cloth
}
function nail(g,m,x,y,z,r=.013){
  cylinder(g,m.iron,x,y,z,r,r*.87,r*.8,8).rotation.x=PI/2
}

// Removable shop boards stand on the inn's existing wood sill. Small
// differences in their edges leave a little of the lamplight visible.
function shutter(root,m){
  const bay=group(root,-4.45,0,-7.8,PI/2)
  for(let i=0;i<9;i++){
    const x=(i-4)*.215,height=2.385+.039*sin(i*7)
    const plank=box(bay,[m.wood,m.weather,m.dark,m.wood][i%4],x,.274+height*.5,.059,
      .21,height,.061,.012)
    plank.rotation.z=.0024*cos(i*4.8)
    plank.rotation.y=.017*sin(i*2)
    for(const y of [.46,2.465])nail(bay,m,x,y,.093,.009)
  }
  for(const y of [.69,2.277]){
    box(bay,m.weather,0,y,.135,1.955,.11,.095,.013)
    for(const s of [-1,1]){
      box(bay,m.iron,s*.812,y,.19,.062,.187,.021,.006)
      for(const v of [-1,1])nail(bay,m,s*.812,y+.064*v,.203)
    }
  }
  for(const s of [-1,1]){
    box(bay,m.dark,s*.92,1.482,.11,.052,2.37,.041,.01)
    box(bay,m.iron,s*.169,1.232,.107,.091,.161,.024,.006)
    nail(bay,m,s*.169,1.257,.145,.023)
    ring(bay,m.iron,s*.169,1.205,.157,.055,.009,true)
  }
  const hanger=group(bay,-.28,0,.248)
  nail(hanger,m,0,2.274,-.017,.019)
  cylinder(hanger,m.tenon,0,2.273,-.033,.014,.097).rotation.x=PI/2
  const tag=group(hanger,.018,1.633,.01)
  tag.rotation.z=-.085
  box(tag,m.weather,0,0,0,.369,.835,.039,.011)
  mesh(tag,new T.PlaneGeometry(.327,.787),closedSign(m),0,0,.0208)
  for(const s of [-1,1]){
    const x=s*.125
    curve(hanger,m.rope,[[0,2.274,-.002],[x*.65,2.179,.031],[x+.05,2.009-s*.011,.039]],.006,7)
    nail(tag,m,x,.373,.023,.011)
  }
}

function wineJars(root,m,red,deck){
  const porch=group(root,-3.981,deck.max.y,-5.51,PI/2)
  const profile=[[.001,0],[.115,0],[.139,.01],[.139,.026],[.16,.077],[.218,.226],
    [.231,.315],[.228,.373],[.196,.443],[.123,.483],[.108,.519],[.118,.539],[.105,.55],[0,.55]]
  for(const [i,x,z,scale] of [[0,-.448,.035,.76],[1,-.018,-.019,1.08],[2,.432,.045,.83]]){
    const jar=group(porch,x,0,z,i*.23-.19)
    jar.scale.setScalar(scale)
    lathe(jar,i===2?m.bowl:m.jar,0,0,0,profile,38)
    for(const y of [.069,.082,.37])ring(jar,m.jar,0,y,0,y<.1?.156+(y-.069)*.39:.227,.004,false,34)
    // A cloth cover gathers into the neck under the binding, then falls
    // away again over the shoulder with a ragged scalloped edge.
    const hem=[[0,.568],[.088,.568],[.123,.562],[.128,.544],[.125,.525],
      [.124,.507],[.132,.494],[.168,.474],[.206,.45],[.222,.417]]
    const cover=patch(72,hem.length-1,(u,v)=>{
      const t=1-v,a=tau*u,pleat=sin(14*a+i)+.48*sin(23*a)
      const [r,h]=hem[Math.round(t*(hem.length-1))]
      const y=h+.006*pleat*t**6
      const d=r+(.002*t+.005*t**5)*pleat
      return [d*cos(a),y,d*sin(a),.5+d*cos(a)*2.15,.5+d*sin(a)*2.15]
    })
    mesh(jar,cover,i===2?m.cloth:red)
    for(let j=0;j<3;j++)ring(jar,m.rope,0,.507+j*.008,0,.13,.006,false,33)
    for(const s of [-1,1])curve(jar,m.rope,[[0,.514,.135],[.03*s,.479,.174],
      [.045*s,.428,.224],[.043*s,.386,.239]],.005,8)
  }
}

function packingChest(root,m,indigo,elevation){
  const x=3.581,z=-9.404
  const g=group(root,x,elevation(x,z)-.004,z,-PI/2+.028)
  for(const s of [-1,1]){
    box(g,m.dark,s*.306,.031,0,.093,.074,.511,.01)
    box(g,m.wood,s*.407,.262,0,.044,.402,.502)
  }
  for(let i=0;i<4;i++)box(g,i%2?m.wood:m.weather,0,.115+i*.093,0,.796,.091,.484,.012)
  box(g,m.dark,0,.455,0,.864,.062,.532,.014)
  for(let j=0;j<3;j++)box(g,m.weather,0,.502,(j-1)*.17,.857,.041,.167,.012)
  for(const s of [-1,1]){
    const x=.292*s
    box(g,m.iron,x,.272,.244,.047,.359,.016,.004)
    box(g,m.iron,x,.491,.267,.052,.086,.013,.003)
    box(g,m.iron,x,.525,0,.05,.014,.522,.004)
    for(const y of [.128,.364,.479])nail(g,m,x,y,y>.45?.278:.254,.009)
    box(g,m.dark,s*.392,.277,.249,.036,.405,.025,.007)
  }
  box(g,m.iron,0,.412,.265,.11,.142,.017,.005)
  box(g,m.edge,0,.423,.278,.045,.113,.015,.005)
  ring(g,m.iron,0,.374,.304,.027,.006,true,16)

  // A rolled quilt, bound twice. The spiral cross sections face out.
  const quilt=group(g,-.041,.697,-.013,.068)
  const roll=patch(38,24,(u,v)=>{
    const a=tau*u,x=(v-.5)*.745
    const cinch=Math.exp(-((Math.abs(x)-.21)**2)/.00045)
    const r=.168+.006*cos(11*a+v)+.008*sin(7*a+v*19)-.022*cinch
    return [x,r*cos(a),r*sin(a),u*1.9,v*1.4]
  })
  mesh(quilt,roll,indigo)
  for(const s of [-1,1]){
    cylinder(quilt,indigo,s*.369,0,0,.163,.008,.16,36).rotation.z=PI/2
    const spiral=[]
    for(let j=0;j<=85;j++){
      const a=j*.345,r=.013+.00174*j
      spiral.push([s*.374,r*cos(a),r*sin(a)])
    }
    curve(quilt,indigo,spiral,.009,94)
    for(const dx of [-.013,0,.013]){
      const hoop=ring(quilt,m.rope,s*.21+dx,0,0,.151,.008,true,35)
      hoop.rotation.y=PI/2
    }
    const tie=s*.21
    curve(quilt,m.rope,[[tie,.044,.149],[tie-.043,.069,.19],[tie+.014,.096,.191],
      [tie,.044,.149],[tie+.05,-.025,.184],[tie+.039,-.172,.172]],.007,16)
  }
  // Leave one loose end hanging over the edge and a coil on the ground.
  curve(g,m.rope,[[.166,.727,.144],[.14,.592,.217],[.146,.54,.268],
    [.164,.433,.3],[.211,.096,.312],[.25,.016,.336]],.007,19)
  const coil=[]
  for(let i=0;i<=75;i++){
    const a=i*.362,r=.104-.00088*i
    coil.push([.146+cos(a)*r,.017+.004*sin(a*2),.336+sin(a)*r*.49])
  }
  curve(g,m.rope,coil,.007,82)
}

function splitSack(scene,root,m,elevation){
  const x=3.387,z=-8.909
  const sack=group(root,x,elevation(x,z),z,-1.21)
  function radius(v){
    const body=.151*Math.pow(Math.max(0,sin(PI*v)),.39)
    return T.MathUtils.lerp(body,.062,T.MathUtils.smoothstep(v,.72,.983))
  }
  const bag=patch(36,32,(u,v)=>{
    const a=tau*u
    const r=radius(v)+.006*sin(a*9+v*11)*sin(v*PI)
    const y=(.124-.074*v)+r*.786*cos(a)
    return [r*sin(a),Math.max(-.005,y),v*.522-.22+.003*sin(a*7)*v**6,u*1.1,v*.747]
  })
  mesh(sack,bag,m.cloth)
  const lip=ring(sack,m.cloth,0,.05,.301,.062,.009,true,27)
  lip.scale.y=.763
  const dark=cylinder(sack,m.dark,0,.05,.277,.065,.016,.069,19)
  dark.rotation.x=PI/2;dark.scale.z=.737
  for(const s of [-1,1]){
    const seam=[]
    for(let i=1;i<24;i++){
      const v=i/25,r=radius(v)
      seam.push([s*r,.124-.074*v,v*.522-.22])
    }
    curve(sack,m.rope,seam,.003,25)
  }
  const rand=randomSequence(75683)
  const grain=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),960)
  const pose=new T.Object3D(),color=new T.Color()
  grain.layers.set(1)
  grain.name='spilled-grain'
  grain.receiveShadow=true
  for(let i=0;i<grain.count;i++){
    const a=rand(0,tau),r=i<765?.139*rand()**.71:rand(.106,.526)
    const xx=x-.343+cos(a)*r-.28*r
    const zz=z+.103+sin(a)*r*.69+.19*r
    const heap=.019*Math.exp(-r*r*146)
    pose.position.set(xx,elevation(xx,zz)+.0025+heap*rand(.18,1.),zz)
    pose.scale.set(rand(.0023,.0042),.003,rand(.005,.009))
    pose.rotation.set(rand(-.44,.44),rand(0,tau),rand(-.38,.38))
    pose.updateMatrix()
    grain.setMatrixAt(i,pose.matrix)
    grain.setColorAt(i,color.setHex(i%4===0?0xbe9256:0xd3b370).multiplyScalar(rand(.53,1.2)))
  }
  scene.add(grain)
}

// Copper change left across two planks, positioned using their true top
// surfaces. The square centre is a hole all the way through the mesh.
export function leaveChange(table,m,heights){
  const face=painted(160,160,c=>{
    const rand=randomSequence(1342)
    c.fillStyle='#886841';c.fillRect(0,0,160,160)
    c.strokeStyle='#bea071'
    c.lineWidth=4;c.strokeRect(62,62,36,36)
    c.font='bold 35px DFKai-SB, KaiTi, serif'
    c.textAlign='center';c.textBaseline='middle'
    for(const [ch,x,y] of [['咸',80,39],['淳',80,121],['元',120,80],['寶',40,80]]){
      c.fillStyle='#362410';c.fillText(ch,x+2,y+2)
      c.fillStyle='#c3a270';c.fillText(ch,x,y)
    }
    for(let i=0;i<940;i++){
      c.fillStyle=i%2?'#294b3ea3':'#55331b66'
      c.fillRect(rand(0,160),rand(0,160),rand(.3,5),rand(.4,3))
    }
  })
  const bronze=new T.MeshStandardMaterial({map:face,roughness:.59,metalness:.57,
    normalMap:m.iron.normalMap,normalScale:new T.Vector2(.27,.27)})
  bronze.userData.fine=true
  const disc=new T.Shape()
  disc.absarc(0,0,.019,0,tau,false)
  const square=new T.Path()
  square.moveTo(-.004,-.004);square.lineTo(-.004,.004)
  square.lineTo(.004,.004);square.lineTo(.004,-.004);square.closePath()
  disc.holes.push(square)
  const geo=new T.ExtrudeGeometry(disc,{depth:.0021,curveSegments:15,
    bevelThickness:.00042,bevelSize:.00048,bevelSegments:1})
  const {position,uv}=geo.attributes
  for(let j=0;j<uv.count;j++)uv.setXY(j,.5+position.getX(j)*25,.5+position.getY(j)*25)
  for(const [x,z,n] of [[.275,.172,1],[.343,.203,1],[.403,.214,4],[.444,.268,1],[.321,.345,1],[.507,.307,1]]){
    const top=heights[Math.round(z/.192)+2]
    for(let i=0;i<n;i++){
      const at=group(table,x+.002*sin(4*i),top+.0011+.0032*i,z+.001*cos(i*7),x*52+i*1.13)
      mesh(at,geo,bronze).rotation.x=-PI/2
      ring(at,bronze,0,.0023,0,.0164,.00082,false,24)
    }
  }
  const braid=new T.MeshStandardMaterial({color:0x832f19,roughness:.91})
  braid.userData.fine=true
  curve(table,braid,[[.404,.006+heights[3],.214],[.404,.017+heights[3],.214],
    [.383,.013+heights[3],.218],[.361,.004+heights[3],.24],[.316,.004+heights[3],.256],
    [.259,.004+heights[3],.248],[.228,.004+heights[3],.208]],.0019,29)
}

// Water kept near the gate, echoing the fire warning on the notice.
// The dipper lies across both lips. The water reuses the tea reflection.
function waterTub(root,m,elevation){
  const x=3.566,z=-23.8
  const tub=group(root,x,elevation(x,z)-.006,z,-1.216)
  const count=22
  for(let i=0;i<count;i++){
    const side=group(tub,0,0,0,tau*i/count)
    const h=.601+.008*cos(i*2.3)
    const plank=box(side,[m.weather,m.wood,m.weather,m.dark,m.wood][i%5],
      0,h*.5,.276,.0805,h,.034,.005)
    // Taper the stave itself, so the seams close up at the base.
    plank.geometry=plank.geometry.clone()
    const p=plank.geometry.attributes.position
    for(let j=0;j<p.count;j++){
      const lean=.065*p.getY(j)
      p.setXYZ(j,p.getX(j)*(1+lean/.276),p.getY(j),p.getZ(j)+lean)
    }
    plank.geometry.computeVertexNormals()
    if(i%4===0)for(const y of [.101,.492])nail(side,m,0,y,.304+.065*(y-.3),.009)
  }
  for(const y of [.101,.492]){
    const r=.296+.065*(y-.3)
    lathe(tub,m.iron,0,y,0,[[r-.007,-.019],[r,-.018],[r+.003,.017],[r-.006,.019]],44)
    ring(tub,m.iron,0,y-.016,0,r,.003,false,44)
  }
  const water=m.tea.clone()
  water.onBeforeCompile=m.tea.onBeforeCompile
  water.color.set(0x213937)
  lathe(tub,water,0,0,0,[[.281,.53],[.267,.526],[0,.526]],44)
  const dipper=group(tub,0,.609,.091,.168)
  beam(dipper,m.weather,[-.382,0,0],[.121,0,0],.017,.014,15)
  beam(dipper,m.weather,[.271,0,0],[.334,0,0],.016,.014,15)
  for(let i=0;i<6;i++)ring(dipper,m.rope,.071+i*.008,0,0,.016,.004,true,12).rotation.y=PI/2
  lathe(dipper,m.bowl,.193,0,0,[[0,-.056],[.039,-.05],[.072,-.026],[.083,.003],
    [.086,.043],[.08,.048],[.075,.044],[.07,.003],[.053,-.026],[0,-.044]],29)
  ring(dipper,m.bowl,.193,.044,0,.082,.004,false,29)
  const leaf=patch(6,9,(u,v)=>{
    const a=sin(PI*v)
    return [a*(.5-u)*.05,.001+.006*a*Math.abs(u-.5),v*.092-.046]
  })
  mesh(tub,leaf,m.lichen,-.101,.528,-.128).rotation.y=-.56
}

export function streetStory(scene,root,m,street,porch){
  const red=fabric(m,0xa83c27)
  const indigo=fabric(m,0x62869a)
  shutter(root,m)
  wineJars(root,m,red,porch)
  packingChest(root,m,indigo,street.elevation)
  splitSack(scene,root,m,street.elevation)
  waterTub(root,m,street.elevation)
  return postNotice(scene,root,m)
}
