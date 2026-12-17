import {gateWood,gateFinish,towerFinish,tileCourses} from './heritage.js'
import {sideCourt,skyline} from './outskirts.js'
import {facadeDetail,tileEnd,pin,cobweb,fissure} from './facade.js'
import * as T from 'three'
import {mesh,group,box,beam,cylinder,ring,patch,rnd} from './geometry.js'

// Each hipped roof has a curved skin, individual roll tiles, upturned corners,
// end discs, an exposed fascia and a second line of cut rafters.
function roof(p,m,y,w,d,h,lift=.27,hip=.12,drip){
  const sides=[group(p,0,y,0),group(p,0,y,0,Math.PI)]
  for(const g of sides){
    function point(u,t){
      const a=u*2-1
      return [a*(w*.5-hip*t),h*(.6*t+.4*t*t)+lift*Math.pow(a,6)*(1-.68*t),d*(1-t)]
    }
    mesh(g,patch(55,12,(u,v)=>[...point(u,v),u*w*.79,v*d*.79]),m.slate)
    if(drip){
      // Timber soffit, facing down between the roll tiles and the rafters.
      mesh(g,patch(38,4,(u,v)=>{
        const [x,y,z]=point(u,.64*(1.-v))
        return [x,y-.053,z,u*w*.61,v*.75]
      }),m.soffit)
    }
    const rows=Math.ceil(w/.162)
    if(drip && g===sides[0])tileCourses(g,m,point,rows,w)
    for(let i=0;i<=rows;i++){
      const u=i/rows
      let [x,dy,z]=point(u,0)
      const phase=13.34*i+1.78*w+y
      x+=.006*Math.sin(phase*3)
      dy+=.009*Math.sin(phase)
      z+=.017*Math.cos(3.37*phase)
      if(drip && g===sides[0])drip(i,g.localToWorld(new T.Vector3(x,dy-.083,z+.076)))
      const a=point(u,.48),b=point(u,1)
      const roll=i%3===1?m.ceramic:m.slate
      beam(g,roll,[x,dy,z+.055],a,.058,.048,8)
      beam(g,roll,a,b,.048,.042,8)
      const end=cylinder(g,roll,x,dy-.013,z+.052,.077,.068,.072,16)
      end.rotation.x=Math.PI/2
      if(drip && g===sides[0]){
        tileEnd(g,m,x,dy-.013,z+.088,i,w)
        if(Math.sin(i*391.7+w)<-.87){
          end.geometry=end.geometry.clone()
          const p=end.geometry.attributes.position
          for(let j=0;j<p.count;j++)if(p.getZ(j)>.039 && p.getX(j)>.009)
            p.setXYZ(j,p.getX(j)*.57,p.getY(j)-.014,p.getZ(j)*.53)
          end.geometry.computeVertexNormals()
        }
      }
      if(d<3&&!drip&&g===sides[0])ring(g,m.ceramic,x,dy-.013,z+.085,.052,.008,true,14)
      if(i%2===0){
        const tip=point(u,.39)
        beam(g,m.wood,[x,dy-.165,z-.06],[tip[0],tip[1]-.21,tip[2]],.071,.07,7)
      }
    }
    for(let i=0;i<18;i++){
      const a=point(i/18,0),b=point((i+1)/18,0)
      a[1]-=.095;b[1]-=.095
      beam(g,m.dark,a,b,.105,.105,8)
    }
    for(const s of [-1,1]){
      const x=w*.5*s
      beam(g,m.ceramic,[x,lift+.03,d],[(w*.5-hip)*s,h+.35*lift,0],.116,.13)
      beam(g,m.slate,[x-s*.19,lift-.02,d],[x+s*.05,lift+.165,d+.035],.115,.065)
      mesh(g,patch(18,8,(u,v)=>[s*(w*.5-hip*v-.06),v*(h+.32*lift)-.028+lift*.57*(1-v),d*(1-v)*u,u*3,v]),m.slate)
      mesh(g,patch(8,8,(u,v)=>[s*(w*.5-hip*v-.026),h*(.6*v+.4*v*v)+lift*(1-.68*v)-.03-(.24+lift)*(1-u),d*(1-v),u*3,v]),m.slate)
    }
    box(g,m.wood,0,-.29,d-.53,w-.65,.21,.19)
  }
  beam(p,m.ceramic,[-w*.5+hip,y+h+.085,0],[w*.5-hip,y+h+.085,0],.164)
  for(const s of [-1,1]) {
    const x=s*(w*.5-hip)
    beam(p,m.ceramic,[x-s*.36,y+h+.074,0],[x+s*.07,y+h+.46,0],.17,.097)
  }
}
function lattice(p,m,x,y,z,width,height,count,fine=false){
  const thick=fine?.026:.046
  const sx=width/count
  box(p,m.shadow,x,y,z-.045,width,height,.075)
  if(z<1)m.room(p,x,y,z,width,height)
  for(let i=0;i<=count;i++){
    const xx=x-width/2+i*sx
    box(p,i%4===0?m.wood:m.weather,xx,y,z+.028,thick*(i%4===0?1.8:1),height,.051,.006)
  }
  const n=Math.round(height/(sx*1.36))
  for(let i=0;i<=n;i++){
    const yy=y-height*.5+i*height/n
    box(p,m.wood,x,yy,z+.047,width,thick,.046,.006)
  }
  if(fine)for(let j=0;j<2;j++)for(let i=0;i<count;i+=2)
    box(p,m.weather,x-width*.5+(i+.5)*sx,y+(j-.5)*(height-height/n),z+.049,.021,height/n,.03,.004)
}
function bracket(g,m,x,y,z){
  for(let i=0;i<3;i++){
    box(g,m.wood,x,y+i*.152,z+.114*i,.35+i*.256,.13,.31)
    box(g,m.weather,x,y+i*.152+.077,z+.16*i,.14,.12,.48+i*.23)
    for(const j of [-1,1])box(g,m.dark,x+j*(.12+i*.122),y+i*.152+.091,z+i*.114,.114,.10,.19)
  }
}
function tower(root,m,details){
  const g=group(root,1.05,0,-32.6)
  for(let i=0;i<2;i++){
    const y=i===0?8.29:11.84
    const w=i===0?12.66:11.46
    const ht=i===0?3.35:2.69
    const d=i===0?3.01:2.82
    const top=y+ht
    box(g,m.dark,0,y+ht*.46,0,w-.45,ht,4.12,.08)
    box(g,m.wood,0,y+.13,0,w+.6,.28,2*d+.55)
    for(let j=0;j<=6;j++){
      const x=(j/6-.5)*w
      for(const s of [-1,1])cylinder(g,m.wood,x,y+ht/2,d*s,.176,ht,.148)
      bracket(g,m,x,top-.96,d)
      box(g,m.wood,x,top-.76,d,.18,.23,1.44)
      if(j===6)continue
      lattice(g,m,x+w/12,y+ht*.47,2.113,w/6-.29,ht*.58,9)
      for(const s of [-1,1]){
        const xx=x+w/12+s*w/24
        box(g,m.weather,xx,top-.78,d+.14,.133,.36,.53)
        box(g,m.weather,xx,top-.61,d+.18,.306,.091,.43)
      }
      beam(g,m.wood,[x+.025,top-1.36,d],[x+.59,top-.58,d+.23],.068)
      beam(g,m.wood,[x+w/6-.025,top-1.36,d],[x+w/6-.59,top-.58,d+.23],.068)
    }
    for(const z of [d,d+.16]){
      box(g,m.weather,0,top-.54,z,w+.8,.19,.23)
      box(g,m.dark,0,top-1.01,z,w+.35,.14,.195)
    }
    for(const yy of [.31,.82])box(g,m.wood,0,y+yy,d+.25,w+.27,.1,.124)
    for(let j=0;j<34;j++)box(g,m.wood,(j/33-.5)*w,y+.49,d+.26,.068,.88,.07)
    const rise=i===0?1.57:2.54
    roof(g,m,top,w+3.06,d+.91,rise,.327,2.20)
    details.push(()=>towerFinish(g,m,top,w,d,rise,i===1))
  }
}
function gate(root,m,details){
  const g=group(root,.61,0,-29)
  const R=2.23, spring=3.38
  // The wall is open through the arch. Course UVs run across the entire span.
  for(const sign of [-1,1]){
    // Concentrate vertices at eye level beside the arch. The existing PBR
    // height map now displaces the actual mortar line and chipped brick faces.
    mesh(g,patch(160,132,(u,v)=>{
      const t=sign>0?u:1-u
      const split=130/160,near=5.25
      const offset=t<split?t*near/split:near+(t-split)/(1-split)*(25-R-near)
      const x=sign*(R+offset),y=v*8.52
      const wear=.018*Math.sin(2.3*x+1.78*y)*Math.cos(4.12*x-y)*Math.sin(Math.PI*v)
      return [x,y,.21*(1-v)+.014*Math.sin(x*4+y)+wear,x/3.32+.083*Math.sin(x*1.14)*Math.cos(y*.54),y/3.32+.005*Math.sin(x*2)]
    }),m.wall)
    box(g,m.wall,sign*13.64,4.23,-1.55,22.85,8.5,3,.06)
    for(let i=0;i<8;i++){
      box(g,m.hewn,sign*(R+.254),spring*(i+.5)/8,.18,.52,spring/8-.009,.58,.035)
    }
  }
  mesh(g,patch(48,18,(u,v)=>{
    const x=R*(2*u-1),base=spring+Math.sqrt(Math.max(0,R*R-x*x))
    const y=base+v*(8.52-base)
    return [x,y,.21*(1-y/8.52),x/3.32,y/3.32]
  }),m.wall)
  box(g,m.dark,0,2.95,-.41,4.64,5.94,.36)
  const planks=[gateWood(m.wood),gateWood(m.weather)]
  for(let i=0;i<18;i++){
    const x=R*(2*(i+.5)/18-1)
    const h=spring+Math.sqrt(R*R-x*x)+.19
    box(g,planks[i%5===1?1:0],x,h*.5,-.056,2*R/18-.012,h,.155,.018)
  }
  for(const j of [1.04,3.29,4.56]){
    const w=j>4?3.68:4.43
    box(g,m.iron,0,j,.045,w,.117,.075)
    for(let i=0;i<14;i++)cylinder(g,m.edge,w*((i+.5)/14-.5),j,.099,.038,.048,.023,8).rotation.x=Math.PI/2
  }
  box(g,m.iron,0,2.67,.063,.066,5.34,.049)
  for(const s of [-1,1]){
    box(g,m.iron,s*.38,1.83,.056,.26,.28,.079)
  }
  for(let i=0;i<19;i++){
    const a=(i+.5)*Math.PI/19
    const inner=R-.014,outer=R+rnd(.47,.57)
    const shape=new T.Shape()
    for(const [r,t] of [[inner,-1],[outer,-1],[outer,1],[inner,1]]){
      const xx=r*Math.cos(a+t*.0779),yy=r*Math.sin(a+t*.0779)
      if(!shape.curves.length && t===-1 && r===inner)shape.moveTo(xx,yy)
      else shape.lineTo(xx,yy)
    }
    shape.closePath()
    const geo=new T.ExtrudeGeometry(shape,{depth:.55,bevelThickness:.023,bevelSize:.01,bevelSegments:2})
    mesh(g,geo,m.hewn,0,spring,rnd(-.152,-.096))
  }
  box(g,m.wall,0,8.31,-.72,48,.44,1.92,.06)
  box(g,m.base,0,7.61,.105,47,.15,.32,.022)
  for(let i=-15;i<=15;i++){
    const x=i*1.59
    box(g,m.wall,x,8.797,-.24,1.09,.603,.91,.036)
    box(g,m.base,x,9.116,-.24,1.14,.095,.95)
    box(g,m.shadow,x,8.759,.22,.15,.18,.038)
  }
  // Irregular ledges of worn stone and climbing vegetation at the wall foot.
  for(let s of [-1,1])for(let i=0;i<15;i++)for(let j=0;j<3;j++)
    box(g,m.base,s*(3.33+i*1.06+(j%2)*.4),.182+j*.365,.149,1.044,.36,rnd(.25,.36),.04)
  // Folded leaves, branching stems and tapered clusters running down the mortar.
  const ivy=patch(4,4,(u,v)=>{
    const w=Math.pow(Math.sin(Math.PI*v),.66)*(.96+.14*Math.cos(14*v))
    return [(2*u-1)*w,(v-.5)*2.6,.52*Math.sin(Math.PI*v)-.33*Math.abs(2*u-1)]
  })
  m.moss.side=m.lichen.side=T.DoubleSide
  for(let i=0;i<99;i++){
    const x=rnd(-14,14),start=rnd(6.7,8.3)
    const count=Math.floor(rnd(7,52))
    if(Math.abs(x)<2.9 || rnd()<.29)continue
    for(let j=0;j<count;j++){
      const y=start-.071*j
      const leaf=mesh(g,ivy,rnd()<.8?m.moss:m.lichen,x+Math.sin(j*.19)*.092+rnd(-.108,.108),y,.267-.0246*y+rnd(.02,.078))
      const s=rnd(.039,.091)*(1-.34*j/count);leaf.scale.set(s,s,s);leaf.rotation.set(rnd(-.6,.5),rnd(-.9,.9),rnd(-1.28,1.28))
    }
  }
  tower(root,m,details)
  details.push(()=>gateFinish(g,m,R,spring))
}
function inn(root,m,eaves){
  const g=group(root,-4.45,0,-4.5,Math.PI/2)
  box(g,m.dark,0,3.15,-2.64,13.4,6.33,4.41)
  let porch
  for(let floor=0;floor<2;floor++){
    const y=floor*3.22
    const boards=box(g,m.wood,0,y+.131,-.22,13.52,.26,1.99)
    if(!floor){
      boards.updateWorldMatrix(true,false)
      porch=new T.Box3().setFromObject(boards)
    }
    box(g,m.weather,0,y+3.01,.03,13.65,.26,1.06)
    for(let i=0;i<=6;i++){
      const x=(i-3)*2.2
      cylinder(g,m.base,x,y+.25,.16,.185,.46,.19)
      cylinder(g,m.wood,x,y+1.76,.16,.148,2.93,.127,16)
      bracket(g,m,x,y+2.48,.155)
      for(const s of [-1,1])pin(g,m,x+.224*s,y+2.636,.429,.023)
      if(!floor)fissure(g,m,x,y+.51,.308,.34+.051*i,i)
      if(i===2||i===4)cobweb(g,m,x+.1,y+2.406,.25,.316)
      if(i===6)continue
      const mid=x+1.1
      if(i!==3 || floor){
        lattice(g,m,mid,y+1.98,-.193,2,1.64,14,true)
        for(const s of [-1,1])for(const h of [.29,1.13,2.78])pin(g,m,mid+s*.904,y+h,-.009)
        for(let j=0;j<8;j++)
          box(g,j%3?m.wood:m.weather,mid+(j-3.5)*.246,y+.704,-.194,.238,.93,.083)
        for(const s of [-1,1])box(g,m.wood,mid+s*.96,y+1.55,-.081,.102,2.83,.14)
        for(const h of [.29,1.13,1.29,2.78])box(g,m.weather,mid,y+h,-.075,2.06,.092,.107)
      }else {
        box(g,m.shadow,mid,y+1.46,-.393,2.04,2.88,.06)
        lattice(g,m,mid,1.82,-.332,1.77,1.73,11,true)
        for(const side of [-1,1]){
          box(g,m.weather,mid+side*.835,1.53,-.115,.076,2.62,.17)
          box(g,m.dark,mid+side*.632,.586,-.119,.386,.73,.135)
        }
      }
    }
  }
  for(let i=0;i<=72;i++)box(g,m.wood,(i-36)*.182,3.95,.63,.062,1.213,.062,.008)
  for(let y of [3.46,4.21,4.53])box(g,m.weather,0,y,.632,13.51,.091,.11)
  for(let i=0;i<7;i++)box(g,m.wood,(i-3)*2.2,3.97,.63,.114,1.45,.112)
  // A narrow pitched drip roof above the ground floor gallery.
  const apron=group(g,0,0,.39)
  mesh(apron,patch(16,4,(u,v)=>[(u-.5)*13.53,3.043+v*.42,1.-v*1.15,u*11,v]),m.slate)
  for(let i=0;i<=79;i++){
    const x=(i/79-.5)*13.53
    tileEnd(apron,m,x,3.015,1.052,i,13.53,.91)
    if([56,59,69].includes(i))eaves.push(apron.localToWorld(new T.Vector3(x,2.949,1.036)))
    beam(apron,m.ceramic,[x,3.047,1.01],[x,3.48,-.15],.054,.048,8)
    cylinder(apron,m.slate,x,3.015,1.016,.069,.064,.069,10).rotation.x=Math.PI/2
  }
  roof(group(g,0,0,-2.15),m,6.65,14.26,3.16,1.8)
  return porch
}
function cottage(root,m,side,z,width,y,eaves){
  const g=group(root,side*4.56,0,z,-side*Math.PI/2)
  const shell=box(g,m.plaster,0,y*.5,-1.93,width,y,3.82,.047)
  // Subdivide only the exposed render coat. Reuse the wall UV origin.
  const uv=shell.geometry.attributes.uv
  const offset=uv.getX(Math.floor(uv.count*4/6))%1
  mesh(g,patch(Math.ceil(width*16),48,(u,v)=>{
    const a=u*(width-.087),b=v*(y-.085)
    return [a-(width-.087)/2,b+.042,-.001,a/3.3+offset,b/3.3+offset]
  }),m.renderCoat)
  box(g,m.base,0,.226,-.08,width+.04,.47,.37,.027)
  box(g,m.dark,0,y-.226,.03,width,.155,.34)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*width/4
    if(i===1 || i===3){
      const mid=i===1?1.28:1.69
      const bay=group(g,side===1 && width>12 && i===1?-1.42:0,0,0)
      const height=i===1?2.52:1.21
      box(bay,m.shadow,x,mid,.01,1.25,height,.058)
      if(i===3)lattice(bay,m,x,mid,.077,1.19,height,8)
      else for(let j=0;j<8;j++)box(bay,m.dark,x+.146*(j-3.5),mid,.067,.14,height,.071)
      for(let s of [-1,1]){
        box(bay,m.wood,x+.64*s,mid,.115,.103,height+.19,.14)
        box(bay,m.weather,x,mid+height*.5*s,.114,1.5,.101,.167)
      }
    }
    if(i===1){
      const slit=mesh(g,new T.PlaneGeometry(.004,2.21),m.lamp,x+(width>12?-1.42:0),1.27,.074)
      slit.castShadow=false
    }
    const xx=x-width/8
    cylinder(g,m.wood,xx,y*.5,.094,.112,y,.095)
    beam(g,m.dark,[xx,y-.82,.12],[xx,y-.19,.77],.06)
    fissure(g,m,xx,.48,.203,.64+.12*i,x)
    if(i===2)cobweb(g,m,xx+.083,y-.33,.178,.32)
  }
  for(let i=0;i<Math.ceil(width/.68);i++)
    box(g,m.base,i*.68-width*.5+.32,.061,.412,.657,rnd(.125,.21),.48,.044)
  const roofRoot=group(g,0,0,-2.109)
  // Collect a few actual tile lips before batching the static houses.
  const outlets=width>12?[23,50,64,79]:width>7?(side===1?[22,43]:[24]):(side===1?[4]:[20])
  roof(roofRoot,m,y+.11,width+.29,2.85,2.17,.14,.12,(i,p)=>{
    if(outlets.includes(i))eaves.push(p)
  })
}
export function architecture(root,m){
  facadeDetail(m)
  const details=[]
  gate(root,m,details)
  const eaves=[]
  const porch=inn(root,m,eaves)
  cottage(root,m,1,-3.62,14.1,3.58,eaves)
  for(const s of [-1,1]){
    cottage(root,m,s,-14.72,7.92,3.21,eaves)
    cottage(root,m,s,-21.49,5.68,2.88,eaves)
  }
  // Recessed courtyard and connecting gables. All seams lap below grade.
  for(const side of [-1,1]){
    for(const [z,w,h] of [[4.15,5.74,3.36],[-26.78,5.44,2.73],[-10.8,1.57,2.85]]){
      const g=group(root,side*4.89,0,z,-side*Math.PI/2)
      // Reuse the original panels at the back of the recessed courtyard.
      const court=side===1 && z===-26.78
      const wall=court?group(g,0,0,-5.15):g
      box(wall,m.plaster,0,h*.5-.075,-.45,w,h+.15,1.04,.04)
      box(wall,m.base,0,.18,.03,w,.53,.28,.03)
      if(court)details.push(()=>sideCourt(g,m,w,h))
      box(g,m.dark,0,h-.08,.02,w,.17,.34)
      if(w<2)continue
      roof(group(g,0,0,-.53),m,h+.034,w+.25,1.16,.59,.085)
      for(const x of [-1.85,0,1.85])cylinder(g,m.dark,x,h*.5,.099,.077,h,.07)
      for(const x of [-.92,.92]){
        const bay=court && x>0?wall:g
        lattice(bay,m,x,1.61,.135,1.23,1.13,7)
        box(bay,m.weather,x,.99,.135,1.37,.09,.21)
      }
    }
  }
  const back=group(root,0,0,6.4,Math.PI)
  box(back,m.plaster,0,1.73,-1,14,3.66,2)
  box(back,m.base,0,.18,.06,14,.48,.33)
  for(const x of [-3.62,-1.91,1.91,3.62]){
    lattice(back,m,x,1.76,.072,1.3,1.5,9,true)
    box(back,m.wood,x,.954,.086,1.44,.129,.29)
  }
  for(const x of [-4.45,-2.77,-1.06,1.06,2.77,4.45]){
    cylinder(back,m.wood,x,1.73,.182,.119,3.61,.092,16)
    cylinder(back,m.base,x,.25,.182,.162,.53,.137,16)
    bracket(back,m,x,2.87,.182)
  }
  box(back,m.dark,0,3.49,.09,11,.28,.41)
  for(let j=0;j<12;j++)box(back,m.wood,(j-5.5)*.16,1.43,.204,.152,2.53,.154)
  for(const s of [-1,1])ring(back,m.iron,s*.17,1.43,.34,.081,.014,true)
  for(const y of [.31,2.51,2.83])box(back,m.dark,0,y,.212,2.22,.157,.21)
  for(let j=0;j<2;j++)box(back,m.hewn,0,.055+.11*j,.48-j*.13,2.41-j*.26,.145,.85-.28*j,.035)
  roof(group(back,0,0,-.84),m,3.59,13,2.16,1.41)
  return {eaves,porch,finish:()=>{
    for(const build of details)build()
    skyline(root,m)
  }}
}
