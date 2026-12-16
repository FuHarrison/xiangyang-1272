import * as T from 'three'

// Only detached blades need a serrated contour, petiole and vein network.
// Share both assets between the root beds and the moving leaf instances.
const blades=new Map()
export function detachedBlade(red){
  if(blades.has(red))return blades.get(red)
  const p=[],uv=[],indices=[],color=[]
  const segments=22
  function row(y,w,bend,light,stem=false){
    const center=y*.036+.013*Math.sin(8*y)
    for(const side of [-1,0,1]){
      const x=side*w*(side===1?.96:1)
      const curl=stem?0:Math.abs(x)*(.12+side*.06*Math.sin(9*y))
      p.push(center+x,y+side*.019*w,bend-curl)
      uv.push(.5+x*.84,Math.max(0,y))
      const l=light*(side===0?1.22:.79+.073*side)
      color.push(l,l*(.93+.17*y),l*.79)
    }
    const n=p.length/3-3
    if(n)for(let j=n;j<n+2;j++)indices.push(j-3,j-2,j,j,j-2,j+1)
  }
  row(-.155,.012,.011,.42,true)
  for(let i=0;i<=segments;i++){
    const t=i/segments
    const tooth=i%2===0?.027:-.015
    const w=red?.569*Math.pow(Math.sin(Math.PI*Math.pow(t,.876)),1.21)*(1-.48*t+.21):
      .416*Math.pow(Math.sin(Math.PI*t),.77)+tooth
    const clean=Math.max(.009,w*(1.+.03*Math.sin(31*t)))
    row(t,clean,.026*Math.sin(t*5)-.064*t*t,.94+.086*Math.sin(t*14))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=384
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#eee3c7';ctx.fillRect(0,0,256,384)
  for(let i=0;i<1260;i++){
    const x=128+124*Math.sin(i*431.65),y=192+192*Math.sin(i*134.94+.41)
    const r=i%31===0?5:1.1
    ctx.fillStyle=i%4===0?'#53271158':'#82381825'
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  for(let i=0;i<12;i++)for(const s of [-1,1]){
    const y=370-i*29+s*4
    ctx.beginPath();ctx.moveTo(128,y)
    ctx.quadraticCurveTo(128+s*50,y-18,128+s*111,y-109)
    ctx.strokeStyle='#8a4c1975';ctx.lineWidth=2.7;ctx.stroke()
    ctx.strokeStyle='#ffeaa9d1';ctx.lineWidth=1.36;ctx.stroke()
  }
  ctx.fillStyle='#6e3a20a1';ctx.fillRect(125,0,6,384)
  ctx.fillStyle='#fff0bd';ctx.fillRect(127,0,2,384)
  // Ragged margins, dry spots and a few translucent bites.
  const edge=ctx.createLinearGradient(0,0,256,0)
  for(const [u,c] of [[0,'#592506e2'],[.16,'#a2681d2a'],[.5,'#b37e4700'],[.86,'#7c510a38'],[1,'#512007cf']])
    edge.addColorStop(u,c)
  ctx.fillStyle=edge;ctx.fillRect(0,0,256,384)
  for(const [x,y,r] of [[41,222,6],[51,229,3],[211,176,4],[88,104,2],[29,157,9]]){
    ctx.globalCompositeOperation='source-over'
    ctx.fillStyle='#6a3106c7'
    ctx.beginPath();ctx.arc(x,y,r+2,0,Math.PI*2);ctx.fill()
    ctx.globalCompositeOperation='destination-out'
    ctx.fillStyle='black'
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.4})
  const blade={geo,mat}
  blades.set(red,blade)
  return blade
}
