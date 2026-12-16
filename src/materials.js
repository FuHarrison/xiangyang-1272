import {patina,tableWear,teaSurface} from './surfaceWear.js'
import elmURL from '../assets/detail/elm-bark.png'
import earthURL from '../assets/detail/earth.png'
import carbonURL from '../assets/detail/charcoal.png'
import * as T from 'three'
import {age} from './shaders.js'
const paths=import.meta.glob('../assets/textures/*.jpg',{eager:true,query:'?url',import:'default'})
const types=['wall_brick','plaster','wood','stone_road','burlap']
const channels=['albedo','normal','roughness','height']
export function painted(w,h,fn,linear=false) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  fn(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  if(!linear)map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
export const plain=(color,roughness=.82,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
// Tangent-space microrelief from periodic central differences of image luminance.
function relief(image,strength){
  const w=image.width,h=image.height
  return painted(w,h,ctx=>{
    ctx.drawImage(image,0,0)
    const src=ctx.getImageData(0,0,w,h).data
    const dst=ctx.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=4*(y*w+x)
      const u=(src[x?i-3:i+4*w-3]-src[x<w-1?i+5:i-4*w+5])*strength/255
      const v=(src[(i+4*w+1)%src.length]-src[y?i-4*w+1:i+src.length-4*w+1])*strength/255
      const n=127/Math.hypot(u,v,1)
      dst.data.set([128+u*n,128+v*n,128+n,255],i)
    }
    ctx.putImageData(dst,0,0)
  },true)
}
export async function materials(mirror,progress){
  const loader=new T.TextureLoader(),textures={}
  let loaded=0
  await Promise.all(types.flatMap(k=>channels.map(async id=>{
    const t=await loader.loadAsync(paths['../assets/textures/'+k+'_'+id+'.jpg'])
    t.name=k+'_'+id
    if(id==='albedo')t.colorSpace=T.SRGBColorSpace
    t.wrapT=t.wrapS=T.RepeatWrapping
    t.anisotropy=id==='albedo'?8:2
    textures[t.name]=t
    progress(++loaded)
  })))
  const detail={}
  await Promise.all([['earth',earthURL],['carbon',carbonURL],['elmBark',elmURL]].map(async ([name,url])=>{
    const map=await loader.loadAsync(url)
    map.colorSpace=T.SRGBColorSpace
    map.name=name
    const normalMap=relief(map.image,name==='earth'?2.6:2)
    for(const tex of [map,normalMap]){
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=4
    }
    detail[name]={map,normalMap}
    textures[name]=map
    progress(++loaded)
  }))
  Object.assign(mirror,{earthMap:{value:detail.earth.map},earthNormal:{value:detail.earth.normalMap}})
  function surface(key,kind,tile,color,strength,scale){
    const [map,normalMap,roughnessMap,displacementMap]=channels.map(id=>textures[key+'_'+id])
    const settings={map,color,normalMap,normalScale:new T.Vector2(strength,strength),roughnessMap,
      displacementMap,displacementScale:scale,displacementBias:-scale*.65}
    const m=kind==='road'?new T.MeshPhysicalMaterial({...settings,clearcoat:.38,clearcoatRoughness:.21}):new T.MeshStandardMaterial(settings)
    m.userData={tile,timber:kind==='timber'}
    return age(m,kind,mirror)
  }
  const wood=color=>surface('wood','timber',1.32,color,.65,.0017)
  const m={
    elmBark:new T.MeshStandardMaterial({...detail.elmBark,roughness:.95,vertexColors:true,normalScale:new T.Vector2(.93,.93)}),
    elmSoil:new T.MeshStandardMaterial({...detail.earth,roughness:.89,color:0xb79c79}),
    tea:teaSurface(mirror),tabletop:wood(0xf4e4cf),wood:wood(0xedddca),weather:wood(0xffefd7),dark:wood(0x97877f),
    wall:surface('wall_brick','wall',3.32,0xc9cdd2,.86,.028),
    base:surface('wall_brick','wall',2.34,0xdfc8ad,.74,.008),
    plaster:surface('plaster','plaster',3.3,0xfff7ed,.81,.026),
    road:surface('stone_road','road',2.44,0xffffff,.77,0),
    pebble:new T.MeshStandardMaterial({...detail.earth,color:0x968e83,roughness:.85}),
    cloth:surface('burlap','fabric',.72,0xc2a990,.74,.005),
    slate:surface('stone_road','tile',1.25,0xb9c3c8,.46,.002),
    ceramic:surface('wall_brick','tile',.72,0x9b9fa2,.28,.001),
    shadow:plain(0x150e0b),charcoal:new T.MeshLambertMaterial({...detail.carbon}),
    iron:plain(0x58493e,.59,.49),edge:plain(0x9e9285,.42,.63),rope:plain(0x865c39),
    straw:plain(0x836343),lichen:plain(0x6c6d34),moss:plain(0x434721),jar:plain(0x544036,.47),bowl:plain(0x70624b,.43)
  }
  for(const key of ['jar','bowl','iron','edge','rope']){
    const item=m[key]
    item.normalMap=textures.stone_road_normal
    item.normalScale.setScalar(key==='iron'?.43:.22)
    item.roughnessMap=textures.wood_roughness
    item.roughness*=1.22
    item.onBeforeCompile=s=>{
      s.fragmentShader='uniform sampler2D patina;\n'+s.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb*=.42+texture2D(patina,vNormalMapUv*1.5).rrr*3.9;')
      s.uniforms.patina={value:textures.wall_brick_albedo}
    }
  }
  m.renderCoat=surface('plaster','plaster',3.3,0xfff7ed,.94,.03)
  m.renderCoat.userData.fine=true
  m.tabletop.userData.marks=tableWear(painted)
  patina(m,painted)
  m.hewn=surface('stone_road','tile',2.2,0xe1d5c2,.64,.005)
  m.hewn.roughnessMap=textures.wall_brick_roughness
  m.ceramic.roughness=.73
  m.slate.roughness=.78
  for(const key of ['rope','straw','moss','lichen','pebble','charcoal'])m[key].userData.fine=true
  m.shadow.userData.noShadow=true
  m.cloth.side=T.DoubleSide
  m.slate.side=T.DoubleSide
  m.road.userData.noShadow=true
  return {m,loaded:Object.keys(textures)}
}
