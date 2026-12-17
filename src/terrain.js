import {wind,windGLSL} from './wind.js'
import * as T from 'three'
import { group, mesh, patch, rnd } from './geometry.js'

const {sin,cos,abs,floor}=Math
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
const TAU=2*Math.PI
const NX=272,NZ=900,W=11.2,D=37.8,Z=7.2

// The entire walkable region has one mesh. CPU samples of the stone height
// allow the water, pebbles and straw to use the same displaced triangles.
function heightSampler(image){
  const c=document.createElement('canvas'),n=512
  c.width=c.height=n
  const ctx=c.getContext('2d')
  ctx.drawImage(image,0,0,n,n)
  const rgba=ctx.getImageData(0,0,n,n).data
  const get=(x,y)=>rgba[((x&511)+(y&511)*n)*4]/255
  return (u,v)=>{
    const x=u*n-.5,y=-v*n-.5,i=floor(x),j=floor(y),s=x-i,t=y-j
    return (1-t)*((1-s)*get(i,j)+s*get(i+1,j))+t*((1-s)*get(i,j+1)+s*get(i+1,j+1))
  }
}
export function ground(scene,m){
  const street=group(scene)
  const sample=heightSampler(m.road.displacementMap.image)
  const field=[],depth=new Float32Array((NX+1)*(NZ+1))
  const seam=new Float32Array(depth.length)
  const g=patch(NX,NZ,(a,b)=>{
    const x=(a-.5)*W,z=Z-b*D
    const u=x/2.53+.028*sin(z*1.37)+.032*sin(2.1*x+.7*z)
    const v=-z/2.52+.013*sin(2.1*x+z*.88)+.036*cos(z*.92)
    const mix=smooth(-.24,.24,sin(1.28*z+.35*x)+.67*cos(1.77*x-.58*z)+.24*cos(4.1*z))
    const height=sample(u,v)*(1-mix)+mix*sample(u*1.13+.51,v*.92+.36)
    const shoulder=smooth(2.48,3.32,abs(x)+.115*sin(3.4*z)+.07*sin(6*x-8*z))
    // Break a few low stone edges and sink the two worn wheel paths into
    // the actual surface. Both the puddle mask and CPU collisions use this.
    const line=abs(x-.057*sin(.68*z)-.035*cos(z*1.65))
    const rut=(1-smooth(.026,.15,abs(line-.754)))*(.54+.46*cos(2.36*z))
    const cuts=1-smooth(.295,.54,height)
    const chip=cuts*(.5+.5*cos(64*x+z*91)*sin(z*7))
    const undulation=.009*sin(2.56*x+z*.8)*cos(3.09*z)+.005*cos(3.54*x-2.1*z)-.004*rut-.008*chip
    seam[field.length/3]=cuts
    const dry=undulation+.041*(height-.615)
    const gutter=1-smooth(.09,.29,abs(abs(x)-3.25+.093*sin(z*3)))
    const mud=-.009-.012*gutter+.006*cos(3*x+z)*sin(6.4*z)+.003*cos(27*x+14*z)
    const water=-.0065
    const covered=1-smooth(water-.012,water+.004,dry)
    const paving=T.MathUtils.lerp(dry,Math.max(water,dry),covered)
    depth[field.length/3]=(water-dry)*(1-shoulder)
    field.push(mix,shoulder,undulation)
    return [x,T.MathUtils.lerp(paving,mud,shoulder),z,u,v]
  })
  g.setAttribute('terrain',new T.Float32BufferAttribute(field,3))
  const pos=g.attributes.position
  const normal=g.attributes.normal
  const up=new T.Vector3(0,1,0),n=new T.Vector3()
  for(let j=0;j<pos.count;j++){
    n.fromBufferAttribute(normal,j).lerp(up,.55).normalize()
    normal.setXYZ(j,n.x,n.y,n.z)
  }
  // Interior vertices can be skipped once relief is subpixel. Keep all
  // samples along shared edges, so different densities meet without cracks.
  function coarseStrip(row){
    const index=[],stride=NX+1
    for(let j=0;j<75;j+=3)for(let x=0;x<NX;x+=2){
      const a=(j+row)*stride+x,b=a+3*stride
      if(j===0)index.push(a,b,a+1,a+1,b,a+2)
      else index.push(a,b,a+2)
      if(j===72)index.push(b,b+1,a+2,b+1,b+2,a+2)
      else index.push(b,b+2,a+2)
    }
    return new T.Uint32BufferAttribute(index,1)
  }
  const strips=[]
  // Chunk the continuous grid into strips without splitting its shared normals.
  // Only the index ranges change so seams stay identical across culling boundaries.
  for(let row=0;row<NZ;row+=75){
    const strip=new T.BufferGeometry()
    for(const [key,attr] of Object.entries(g.attributes))strip.setAttribute(key,attr)
    strip.index=g.index
    strip.setDrawRange(6*NX*row,6*NX*75)
    const z=Z-D*(1-(row+37.5)/NZ)
    strip.boundingSphere=new T.Sphere(new T.Vector3(0,0,z),Math.hypot(W/2,D*37.5/NZ,.15))
    const paving=mesh(street,strip,m.road)
    paving.name='paving-and-earth-'+row
    const distant=new T.BufferGeometry()
    for(const [key,attr] of Object.entries(g.attributes))distant.setAttribute(key,attr)
    distant.setIndex(coarseStrip(row))
    distant.boundingSphere=strip.boundingSphere
    const half=D*37.5/NZ
    const bounds=new T.Box3(new T.Vector3(-W/2,-.15,z-half),new T.Vector3(W/2,.15,z+half))
    strips.push({paving,strip,distant,z,bounds})
  }
  const frustum=new T.Frustum(),clip=new T.Matrix4()
  street.updateDetail=camera=>{
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    street.inView=false
    for(const {paving,strip,distant,z,bounds} of strips){
      paving.visible=frustum.intersectsBox(bounds)
      if(paving.visible)street.inView=true
      const threshold=paving.geometry===strip?12.6:11.4
      paving.geometry=Math.abs(camera.position.z-z)<threshold?strip:distant
    }
  }
  // Barycentric interpolation matches the diagonal used by PlaneGeometry.
  const interpolate=(x,z,read)=>{
    const a=(x/W+.5)*NX,b=(1-(Z-z)/D)*NZ,i=floor(a),j=floor(b)
    const u=a-i,v=b-j,p=i+j*(NX+1)
    return u+v<=1 ? (1-u-v)*read(p)+u*read(p+1)+v*read(p+NX+1)
      : (u+v-1)*read(p+NX+2)+(1-v)*read(p+1)+(1-u)*read(p+NX+1)
  }
  const top=i=>pos.getY(i),water=i=>depth[i]
  street.elevation=(x,z)=>interpolate(x,z,top)
  const seamValue=i=>seam[i]
  street.seam=(x,z)=>interpolate(x,z,seamValue)>.44
  street.pooled=(x,z)=>interpolate(x,z,water)>.001
  const shoulder=i=>g.attributes.terrain.getY(i)
  street.surface=(x,z)=>interpolate(x,z,shoulder)>.5?'mud':street.pooled(x,z)?'water':'stone'
  return street
}

// Irregular chipped shale, rounded clinker and elongated charcoal share
// a superellipsoid base. Continuous noise preserves watertight seams.
export function chipped(seed,detail=2,exponent=.76){
  const g=new T.IcosahedronGeometry(1,detail)
  const p=g.attributes.position
  const shape=x=>Math.sign(x)*Math.pow(abs(x),exponent)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const f=1+.121*sin(4.5*x+seed)*sin(3.8*z-4*y)+.074*cos(7*y+5*x+seed*5)
      +.046*sin(12*z+seed+8*x)*cos(11*y-9*z)
    p.setXYZ(i,f*shape(x)+.121*z*y,f*shape(y)+.06*x,f*shape(z)+.094*x*y)
  }
  g.computeVertexNormals()
  const norm=g.attributes.normal,t=new T.Vector3(),r=new T.Vector3()
  for(let i=0;i<p.count;i++){
    t.fromBufferAttribute(norm,i).lerp(r.fromBufferAttribute(p,i).normalize(),.54).normalize()
    norm.setXYZ(i,t.x,t.y,t.z)
  }
  return g
}

export function verge(root,m,elevation){
  const geo=new T.BufferGeometry(),points=[],colors=[],indices=[],weights=[]
  const tones=['#977041','#ab8755','#b99665','#78603e','#c5a571','#8d6f45'].map(s=>new T.Color(s))
  for(let j=0;j<1450;j++){
    const pile=j<520
    const x=pile?rnd(-2.53,-1.29):rnd(2.68,4.2)*(j%2?1:-1)
    const z=pile?rnd(-5.48,-3.83):rnd(-23,.8)
    const radius=((x+1.89)**2+(z+4.55)**2)
    const angle=pile?rnd(-.91,.91)+sin(z*6):rnd(0,TAU)
    const length=rnd(.06,.41),width=rnd(.0015,.0051)
    const bend=rnd(-.038,.038),arch=rnd(.001,.013),tone=tones[j%tones.length]
    const start=points.length/3
    for(let i=0;i<=7;i++){
      const t=i/7,bow=4*t*(1-t)
      const xx=x+length*t*cos(angle)-sin(angle)*bend*bow
      const zz=z+length*t*sin(angle)+cos(angle)*bend*bow
      const thickness=width*(1-t*.68)
      const h=elevation(xx,zz)+.0016+arch*bow+(pile?.028*bow*Math.exp(-3*radius):0)
      for(const side of [-1,1]){
        points.push(xx+side*thickness*sin(angle),h+.00063*side,zz-side*thickness*cos(angle))
        const fade=(.78+.22*t)*(side===1?1:.78)
        // Use the otherwise unused UVs for flexible tips on a sparse subset.
        const loose=(j*73%101)<19
        weights.push(loose?t*t:0,j*1.254)
        colors.push(tone.r*fade,tone.g*fade,tone.b*fade)
      }
      const b=start+2*i
      if(i)indices.push(b-2,b,b-1,b-1,b,b+1)
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(weights,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const straw=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94})
  straw.userData.noShadow=straw.userData.fine=true
  straw.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,wind.uniforms)
    shader.vertexShader=windGLSL+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float gust=smoothstep(.24,.91,windFrame.z);
      float swish=uv.x*gust*(.68+.22*sin(windClock*9.+uv.y)+.1*sin(15.1*windClock+uv.y*.91));
      transformed.xz+=windFrame.xy*.021*swish;
      transformed.y+=.011*swish;`)
  }
  mesh(root,geo,straw)
  const stone=Array.from({length:8},(_,i)=>chipped(i*4.71,1+i%2))
  const grit=Array.from({length:4},(_,i)=>chipped(i*4.71,0))
  for(let i=0;i<780;i++){
    const x=rnd(2.74,4.17)*(i%2?1:-1),z=rnd(-24,3),size=.008+.065*rnd()**2
    const obj=mesh(root,size<.033?grit[i%4]:stone[i%8],m.pebble,x,elevation(x,z),z)
    obj.scale.set(size,size*rnd(.29,.72),size*rnd(.6,1.36))
    obj.rotation.set(rnd(-.2,.2),rnd(0,TAU),rnd(-.23,.23))
  }
}
