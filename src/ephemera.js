import * as T from 'three'
import {painted} from './materials.js'
import {group,mesh,box,beam,cylinder,patch} from './geometry.js'
import {randomSequence} from './tree.js'
import {wind} from './wind.js'

const {sin,cos,PI}=Math
const font='DFKai-SB, BiauKai, KaiTi, "Noto Serif TC", serif'

// Fictional shop and neighbourhood texts, typeset vertically right to left.
// Work entirely in the local canvas so strokes stay legible at grazing angles.
function ink(c,random,str,x,y,size,pitch=size*1.13){
  c.textAlign='center'
  c.textBaseline='middle'
  c.font=size+'px '+font
  for(const letter of str){
    c.save()
    c.translate(x+random(-2,2),y+random(-2,2))
    c.rotate(random(-.046,.046))
    c.scale(random(.93,1.05),random(.96,1.07))
    c.fillText(letter,0,0)
    c.restore()
    y+=pitch
  }
}

function seal(c,x,y,s){
  c.save()
  c.translate(x,y)
  c.rotate(-.066)
  c.strokeStyle=c.fillStyle='#953222c2'
  c.lineWidth=s*.046
  c.strokeRect(0,0,s,s)
  // Broken lines of a worn ink stamp.
  for(const side of [0,1]){
    for(let i=0;i<3;i++){
      const a=s*(.109+.45*side+.15*i)
      c.beginPath();c.moveTo(a,.12*s)
      c.lineTo(a,.84*s);c.lineTo(a+.07*s,.84*s);c.stroke()
      c.fillRect(a,(.22+.16*((i+side)%3))*s,.14*s,.05*s)
    }
  }
  c.restore()
}
function parchment(kind){
  const rand=randomSequence(kind==='edict'?917:845)
  const map=painted(768,1024,(c,w,h)=>{
    const grad=c.createRadialGradient(351,446,44,384,512,620)
    grad.addColorStop(0,'#eedba7');grad.addColorStop(.74,'#d8ba7f')
    grad.addColorStop(1,'#a87741')
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    for(let i=0;i<310;i++){
      const x=rand(0,w),y=rand(0,h),s=rand(7,96)
      const mark=c.createRadialGradient(x,y,0,x,y,s)
      mark.addColorStop(0,i%3?'#5026070a':'#fff2c11e');mark.addColorStop(1,'#55290900')
      c.fillStyle=mark;c.fillRect(x-s,y-s,s*2,s*2)
    }
    if(kind==='edict'){
      c.strokeStyle='#94361d99';c.lineWidth=4
      c.strokeRect(50,46,w-100,h-100)
      c.strokeRect(58,54,w-116,h-116)
      c.fillStyle='#302212'
      ink(c,rand,'告',482,158,146)
      ink(c,rand,'示',286,158,146)
      c.fillRect(87,256,594,3)
      for(const [i,line] of ['城中諸坊人戶','入夜各閉門戶','風燥慎護燈燭','家家備水防火'].entries()){
        c.fillStyle=i===2?'#35200e':'#2e2318'
        ink(c,rand,line,624-122*i,339,77,92)
      }
      ink(c,rand,'咸淳八年秋',132,514,52,62)
      seal(c,94,826,92)
    }else{
      c.fillStyle='#5c361da1'
      for(let j=0;j<6;j++)ink(c,rand,'米麥豆粟茶鹽布帛',670-110*j,66,58,102)
      seal(c,72,844,106)
    }
    for(let j=0;j<3;j++){
      const x=(j+1)*192
      c.fillStyle='#6939071b';c.fillRect(x,0,6,h)
      c.fillStyle='#ffe5bf36';c.fillRect(x-4,0,4,h)
    }
    for(let i=0;i<51000;i++){
      c.fillStyle=i%3===0?'#622f1244':'#fce5aa55'
      c.fillRect(rand(0,w),rand(0,h),rand(1,4),rand(.28,2.1))
    }
    c.globalCompositeOperation='destination-out'
    c.fillStyle='#000'
    for(let x=0;x<w;x+=2){
      const bite=11+8*sin(x*.19)+4*sin(x*.056)+rand(0,16)
      c.fillRect(x,h-bite,3,bite+2)
      c.fillRect(x,0,3,rand(0,9))
    }
    for(let i=0;i<290;i++){
      const x=i%2?0:w,y=rand(0,h)
      c.beginPath();c.ellipse(x,y,rand(1,11),rand(3,22),0,0,2*PI);c.fill()
    }
    for(let i=0;i<19;i++){
      const x=rand(0,w),y=h-rand(14,95)
      c.beginPath();c.moveTo(x,y);c.lineTo(x+5,h);c.lineTo(x-17,h);c.fill()
    }
  })
  map.anisotropy=8
  return map
}

export function closedSign(m){
  const map=painted(320,768,(c,w,h)=>{
    const rand=randomSequence(613)
    c.fillStyle='#cfaa6b';c.fillRect(0,0,w,h)
    c.strokeStyle='#6b290f';c.lineWidth=6;c.strokeRect(14,13,w-28,h-26)
    c.fillStyle='#2f1a0b'
    ink(c,rand,'暫歇',160,233,234,276)
    seal(c,42,639,67)
    for(let i=0;i<6800;i++){
      c.fillStyle=i%2?'#56210942':'#dbb78785'
      c.fillRect(rand(0,w),rand(0,h),rand(.4,2.5),rand(2,15))
    }
  })
  const mat=new T.MeshStandardMaterial({map,roughness:.9,normalMap:m.wood.normalMap,normalScale:new T.Vector2(.16,.16)})
  mat.userData.fine=true
  return mat
}

function paper(m,kind){
  const mat=new T.MeshStandardMaterial({
    map:parchment(kind),normalMap:m.cloth.normalMap,normalScale:new T.Vector2(.079,.079),
    alphaTest:.51,side:T.DoubleSide,roughness:.97
  })
  mat.userData.fine=true
  return mat
}

export function postNotice(scene,root,m){
  const z=-1.993,base=group(root,4.492,1.627,z,-PI/2)
  for(let j=0;j<6;j++){
    const x=(j-2.5)*.24
    box(base,j%2?m.dark:m.wood,x,.015*sin(j*3),0,.236,1.54+.031*cos(j*9),.088,.014)
  }
  for(const side of [-1,1]){
    box(base,m.weather,0,side*.734,.056,1.54,.074,.082)
    box(base,m.dark,side*.719,0,.042,.071,1.52,.101)
    for(const edge of [-1,1])
      cylinder(base,m.iron,side*.685,edge*.734,.101,.017,.015,.014,9).rotation.x=PI/2
  }
  const old=paper(m,'old')
  old.color.set(0x997347)
  for(const side of [-1,1]){
    const scrap=patch(11,18,(u,v)=>{
      const edge=.047*sin(26*v+side*2)+.049*cos(15*v+side)+.032*sin(61*v)
      return [side*.485+(u-.5)*(.236+edge),(.707+.226*side)*(v-.5)+.027*sin(7*u),.052+.004*cos(u*12+v*22)]
    })
    const o=mesh(base,scrap,old,0,side*.124,0)
    o.rotation.z=.107*side
  }
  const sheet=patch(24,34,(u,v)=>{
    const h=1-v
    const curl=Math.pow(h,4)*(.046+.056*u)
    return [(u-.5)*.927+.014*h,(v-.5)*1.272+.012*sin(14*u)*h,
      .071+curl+.005*sin(u*25+v*7)+.003*cos(v*34)]
  })
  const notice=mesh(scene,sheet,paper(m,'edict'),4.492,1.627,z)
  notice.rotation.y=-PI/2
  notice.name='neighbourhood-notice'
  notice.castShadow=false
  const p=sheet.attributes.position,rest=p.array.slice()
  for(const x of [-.377,.38]){
    cylinder(base,m.iron,x,.586,.076,.017,.019,.014,10).rotation.x=PI/2
    beam(base,m.rope,[x-.03,.586,.082],[x+.032,.586,.082],.004)
  }
  // Keep the fastened edge fixed as the free, curled edge lifts off the wood.
  function updateNotice(camera){
    // No need to update a paper curl once it is far down the street.
    if(camera.position.distanceToSquared(notice.position)>144)return
    for(let j=0;j<p.count;j++){
      const k=j*3,u=sheet.attributes.uv.getX(j),v=sheet.attributes.uv.getY(j)
      const f=(1-v)**2
      const flutter=sin(wind.travel*5.1+u*9+v*4)+.31*cos(wind.time*10.7-u*6.2)
      const force=f*(.008+.028*wind.gust)*(.84+.53*flutter)
      p.setXYZ(j,rest[k]+wind.z*force,rest[k+1]+force*.28,rest[k+2]-wind.x*force)
    }
    p.needsUpdate=true
    sheet.computeVertexNormals()
  }
  return {updateNotice,noticeEdge:()=>p.getZ(p.count-1)}
}
