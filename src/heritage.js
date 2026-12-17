import * as T from 'three'
import {mesh,group,box,beam,curve,ring,patch,cylinder} from './geometry.js'
import {randomSequence} from './tree.js'

const {sin,cos,PI}=Math
const tau=2*PI

// Keep the timber's normal, wear and bounce shaders. The streaks begin
// immediately under each cross strap and follow the grain down the boards.
export function gateWood(original){
  const timber=original.clone()
  timber.customProgramCacheKey=()=> 'gate-planks'
  timber.onBeforeCompile=shader=>{
    original.onBeforeCompile(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      float rainX=vPlace.x*19.+.38*n2(vPlace.xy*3.);
      float runoff=n2(vec2(rainX,vPlace.y*.65));
      float under=mod(3.29-vPlace.y,2.25);
      if(vPlace.y>3.29)under=4.56-vPlace.y;
      float stain=step(0.,under)*exp(-max(under,0.)*(3.+6.*runoff));
      float soak=(1.-smoothstep(.05,.91,vPlace.y+.32*runoff));
      float scuff=1.-smoothstep(.08,.55,length(vec2(abs(vPlace.x-.61)-.38,vPlace.y-1.68)));
      diffuseColor.rgb*=1.-.48*stain-.35*soak;
      diffuseColor.rgb+=vec3(.057,.029,.009)*(scuff+.13)*runoff;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.031,.013),stain*runoff*.44);
      #include <roughnessmap_fragment>`)
  }
  return timber
}

// Use one shared, curved boss at several scales. The outer flange meets
// the timber, the cap overlaps the flange, and the bail hangs from a staple.
function doorFittings(g,m){
  const metal=m.edge.clone()
  metal.color.set(0x9a805d)
  metal.metalness=.67
  metal.roughness=.52
  metal.normalScale.setScalar(.19)
  metal.userData.fine=true
  metal.onBeforeCompile=m.edge.onBeforeCompile
  const dome=new T.SphereGeometry(1,12,8)
  const bail=new T.TorusGeometry(.147,.024,16,64)
  function stud(x,y,z,r,mat=metal){
    mesh(g,dome,mat,x,y,z).scale.set(r,r,r*.59)
  }
  const plate=patch(96,6,(u,v)=>{
    const a=tau*(1-u),r=v*(.216+.019*cos(8*a))
    return [r*cos(a),r*sin(a),.015*(1-v)+.007*cos(PI*6*v),
      .5+r*cos(a)*2,.5+r*sin(a)*2]
  })
  for(const s of [-1,1]){
    const x=s*.38,y=1.83
    // A scalloped mounting plate, rolled rim and eight peened pins.
    cylinder(g,m.iron,x,y,.063,.205,.091,.202,32).rotation.x=PI/2
    mesh(g,plate,metal,x,y,.113)
    for(const [r,t] of [[.198,.006],[.142,.008],[.107,.005]])
      ring(g,metal,x,y,.122,r,t,true,42)
    for(let j=0;j<8;j++){
      const a=j*PI/4
      stud(x+.169*cos(a),y+.169*sin(a),.133,.016)
    }
    stud(x,y,.133,.095,m.iron)
    // Eye in the YZ plane wraps around the upper arc of the pull ring.
    curve(g,metal,[[x,y+.061,.14],[x,y+.064,.221],[x,y+.033,.266],
      [x,y-.015,.264],[x,y-.051,.217],[x,y-.044,.142]],.019,20)
    const pull=mesh(g,bail,metal,x,y-.152,.215)
    pull.rotation.x=.077
    for(const sign of [-1,1]){
      const cuff=ring(g,m.iron,x+sign*.049,y-.019,.226,.025,.005,true,14)
      cuff.rotation.y=PI/2
      cuff.rotation.x=-sign*.33
    }
    // Reinforce each leaf separately, retaining the dark meeting stile.
    for(const y of [.49,2.68,3.98]){
      for(let j=0;j<8;j++){
        const x=s*(.126+j*.2478)
        cylinder(g,m.iron,x,y,.032,.051,.024,.046,12).rotation.x=PI/2
        stud(x,y,.039,.039)
      }
    }
    for(const y of [1.04,3.29]){
      box(g,m.iron,s*2.047,y,.092,.24,.192,.051,.013)
      for(const j of [-1,1])stud(s*2.047+j*.069,y,.122,.028)
    }
    for(let j=0;j<9;j++)stud(s*.064,.33+j*.558,.03,.023)
  }
}

function stoneWear(g,m,r,spring){
  const rand=randomSequence(4917)
  // Cut facet edges into the narrow raised face of each jamb stone.
  const leaf=patch(3,4,(u,v)=>{
    const span=Math.sin(PI*v)**.69
    return [(u-.5)*span,v-.68,.21*span-.19*Math.abs(2*u-1)]
  })
  for(const side of [-1,1]){
    for(let i=0;i<8;i++){
      const x=side*(r+.253),y=spring*(i+.5)/8
      const w=rand(.426,.491),h=rand(.361,.395),depth=rand(.016,.045)
      const block=box(g,m.hewn,x,y,.458,w,h,.024+depth,.016)
      block.rotation.y=rand(-.027,.027)
      // Clipped corners differ even on adjacent courses.
      block.geometry=block.geometry.clone()
      const geo=block.geometry
      const p=geo.attributes.position,c=rand(.018,.089),sign=i%3?1:-1
      for(let j=0;j<p.count;j++){
        const lost=Math.max(0,p.getX(j)*side+sign*p.getY(j)-.5*(w+h)+c)
        p.setXYZ(j,p.getX(j)-side*.52*lost,p.getY(j)-sign*.48*lost,p.getZ(j))
      }
      geo.computeVertexNormals()
      if(i%3!==2){
        const dx=x+side*rand(-.18,.11),dy=y+h*.5-.018
        const points=[]
        for(let j=0;j<7;j++)points.push([dx+.008*sin(12*j+i)+.012*j,dy-j*.034,.472+depth*.5])
        curve(g,m.dark,points,.0027,10)
      }
    }
    // Roots begin under the projecting string course, then wander down
    // the brick face. Taper both the leaf clusters and the trailing stems.
    for(let i=0;i<11;i++){
      const x=side*(2.84+i*.62+rand(0,.34)),length=rand(.67,4.76)
      const pts=[]
      for(let k=0;k<=18;k++){
        const t=k/18,y=7.585-length*t
        const px=x+.075*sin(t*8+x)+.034*cos(t*22+x)
        const z=.258-.0246*y+.02*sin(px*4+y)
        pts.push([px,y,z])
        if(rand()<.17)continue
        for(const d of [-1,1]){
          const sz=rand(.087,.225)*(1.-.61*t)
          const o=mesh(g,leaf,rand()<.6?m.verdigris:m.moss,px+d*sz*.22,y,z+.021)
          o.rotation.set(rand(-.33,.18),rand(-.55,.55),d*rand(.43,1.22))
          o.scale.set(sz*.67,sz,sz)
        }
      }
      curve(g,m.dark,pts,.007,21)
    }
    // Small moss fans grow out of horizontal joints. The root overlaps
    // the stone so the visible portion always meets the ledge.
    for(let i=0;i<28;i++){
      const x=side*rand(3.06,7.6),y=.365*(1+i%3)
      for(let j=0;j<5;j++){
        const sprig=mesh(g,leaf,j%4?m.moss:m.lichen,x+rand(-.076,.076),y,.296)
        sprig.rotation.set(-1.11+rand(-.29,.27),rand(-.64,.6),rand(-.5,.5))
        const k=rand(.07,.153)
        sprig.scale.set(k*.48,k,k*.39)
      }
    }
  }
}

export function gateFinish(g,m,r,spring){
  doorFittings(g,m)
  stoneWear(g,m,r,spring)
  // A shallow sill with a rubbed top, ending behind the walking limit.
  box(g,m.hewn,0,.016,.219,r*2,.094,.421,.026)
  for(const s of [-1,1]){
    box(g,m.hewn,s*(r+.243),.123,.316,.59,.273,.52,.04)
    box(g,m.base,s*(r+.249),spring-.055,.292,.612,.16,.491,.027)
  }
}

// Concave shoulders on the extending arms nest under the projecting purlin.
function corbel(){
  const shape=new T.Shape()
  shape.moveTo(-.64,.092)
  shape.lineTo(.64,.092)
  shape.lineTo(.64,-.024)
  shape.bezierCurveTo(.36,-.029,.35,-.228,.13,-.236)
  shape.lineTo(-.13,-.236)
  shape.bezierCurveTo(-.35,-.228,-.36,-.029,-.64,-.024)
  shape.closePath()
  return new T.ExtrudeGeometry(shape,{depth:.157,bevelSize:.012,bevelThickness:.009,bevelSegments:1,curveSegments:5})
}

// Turned ceramic ridge ends and a ribbed, upswept hip. Use the same profile
// as the roof skin so every roll follows the eave all the way to the tip.
function ridge(g,m,top,w,d,rise,upper){
  const span=w*.5+1.53,crest=span-2.2
  const y=top+rise+.15
  const shape=new T.Shape()
  shape.moveTo(-.32,-.063)
  shape.quadraticCurveTo(.06,.084,.208,.81)
  shape.quadraticCurveTo(.304,.835,.335,.57)
  shape.lineTo(.336,.28)
  shape.quadraticCurveTo(.327,.163,.53,.12)
  shape.lineTo(.5,.01)
  shape.lineTo(.19,-.089)
  shape.lineTo(-.32,-.063)
  const fin=new T.ExtrudeGeometry(shape,{depth:.175,bevelSize:.024,bevelThickness:.022,bevelSegments:2,curveSegments:7})
  for(const s of [-1,1]){
    const tip=group(g,s*crest,y,0,s<0?PI:0)
    tip.scale.setScalar(upper?1.12:.77)
    mesh(tip,fin,m.ceramic,0,0,-.088)
    for(const side of [-1,1]){
      curve(tip,m.slate,[[-.256,.015,side*.112],[.005,.26,side*.112],[.216,.748,side*.112]],.031)
      ring(tip,m.slate,.18,.194,side*.126,.076,.018,true,16)
    }
    // Edge ridge on the two exposed front hips.
    function hip(t){
      return [s*(span-2.2*t),top+rise*(.6*t+.4*t*t)+.327*(1-.68*t)+.122,(d+.91)*(1-t)]
    }
    const nodes=Array.from({length:13},(_,k)=>hip(k/12))
    curve(g,m.slate,nodes,.095,24)
    for(let j=0;j<10;j++){
      const t=j*.094
      beam(g,m.ceramic,hip(t),hip(t+.021),.111,.109,10)
    }
    const [x,h,z]=hip(0)
    beam(g,m.slate,[x, h-.104,z-.042],[x+s*.029,h+.026,z+.025],.12,.103,12)
    curve(g,m.ceramic,[[x-s*.16,h,z-.15],[x,h+.04,z],[x+s*.14,h+.25,z+.137]],.097,9)
    beam(g,m.slate,[x+s*.128,h+.236,z+.12],[x+s*.198,h+.402,z+.18],.092,.028)
  }
  if(upper){
    for(let k=-6;k<=6;k++)cylinder(g,m.slate,k*crest/7,y-.062,0,.175,.071,.174,14).rotation.z=PI/2
  }
}

export function towerFinish(g,m,top,w,d,rise,upper){
  const arm=corbel()
  const z=d+.62
  for(let i=0;i<=6;i++){
    const x=w*(i/6-.5)
    mesh(g,arm,m.weather,x,top-.417,z-.083)
    box(g,m.dark,x,top-.38,d+.426,.195,.168,.861,.022)
    for(const s of [-1,1]){
      const xx=x+s*.491
      box(g,m.wood,xx,top-.249,z,.227,.176,.278,.028)
      box(g,m.dark,xx,top-.197,z,.304,.068,.284,.009)
      beam(g,m.tenon,[xx,top-.249,z+.13],[xx,top-.249,z+.163],.033,.032)
    }
    // Strut / tie-beam joint with a visible through-tenon and locking pin.
    beam(g,m.weather,[x,top-.927,d+.29],[x,top-.314,d+.946],.094,.087,8)
    box(g,m.weather,x,top-.72,d+.756,.112,.144,.149,.012)
    beam(g,m.tenon,[x-.112,top-.72,d+.772],[x+.112,top-.72,d+.772],.025)
  }
  for(const h of [-.147,-.047]){
    box(g,h<-.1?m.wood:m.weather,0,top+h,z,w+1.41,.11,.199,.017)
  }
  const width=w+3.06
  for(let i=0;i<38;i++){
    const t=(i+.5)/38,x=(t-.5)*width
    const lift=.327*(2*t-1)**6
    beam(g,m.wood,[x,top-.154+lift,d+.757],[x,top+.021+lift,d+.17],.047,.042,7)
  }
  ridge(g,m,top,w,d,rise,upper)
}

// Overlapping half-round sleeves sit directly on the existing tile runs.
// A few edges are chipped. Keep the original outlets for the drip simulation.
export function tileCourses(g,m,point,rows,width){
  const rand=randomSequence(1507+rows)
  for(let i=0;i<=rows;i++){
    const u=i/rows,phase=13.34*i+1.78*width+g.position.y
    const a=point(u,0),b=point(u,.48)
    a[0]+=.006*sin(phase*3);a[1]+=.009*sin(phase)
    a[2]+=.055+.017*cos(3.37*phase)
    for(let k=0;k<4;k++){
      const center=.066+k*.218+rand(-.026,.021)
      const nick=rand()<.24?.052:0
      const phi=rand(.25,.75)
      const sleeve=patch(7,2,(s,t)=>{
        const f=center+.061*t+nick*(1-t)*Math.max(0,1-5*Math.abs(s-phi))
        const r=.067-.011*f-.006*t,ang=PI*(s-.5)
        return [a[0]+(b[0]-a[0])*f+r*sin(ang),
          a[1]+(b[1]-a[1])*f+r*cos(ang),a[2]+(b[2]-a[2])*f,
          s*.17+i*.113,t*.092+k*.23]
      })
      mesh(g,sleeve,rand()<.27?m.ceramic:m.slate)
    }
    // A shallow channel in the gap between the rolls catches roof dust.
    if(i===rows)continue
    const shift=rand(-.013,.013)
    const trough=patch(5,5,(s,t)=>{
      const [x,y,z]=point((i+s)/rows,t*.44)
      const rim=(s-.5)**2
      return [x,y+.006+.093*rim+shift*(1.-t),z+.029*(1.-t),i*.19+s*.16,t*.75]
    })
    mesh(g,trough,i%4?m.slate:m.glaze)
  }
}
