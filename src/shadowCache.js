import * as T from 'three'

// Direction and projection of the key light are fixed. Only its intensity
// varies with clouds. Bake the depth of the static batch on the first frame
// and blit it after each clear, before Three draws moving casters over it.
export function staticShadows(renderer,scene,light){
  // Shadow traversal follows scene order. The static meshes must precede
  // the boundary, and all flags, foliage, lanterns etc. must follow it.
  const fixed=new T.Group()
  const boundary=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({colorWrite:false}))
  boundary.name='static-shadow-boundary'
  boundary.geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0],3))
  boundary.geometry.setDrawRange(0,0)
  boundary.frustumCulled=false
  boundary.castShadow=true
  scene.add(fixed,boundary)

  const {x:w,y:h}=light.shadow.mapSize
  const depth=new T.DepthTexture(w,h,T.UnsignedIntType)
  const cache=new T.WebGLRenderTarget(w,h,{depthTexture:depth,format:T.RedFormat})
  renderer.initRenderTarget(cache)
  let baked=false
  const casters=[]
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    renderer.initRenderTarget(cache)
    for(const o of casters)o.castShadow=true
    casters.length=0
    baked=false
  })
  boundary.onBeforeShadow=(renderer,object,camera,shadowCamera)=>{
    if(shadowCamera!==light.shadow.camera)return
    const target=light.shadow.map
    if(baked){
      renderer.copyTextureToTexture(depth,target.depthTexture)
    }else{
      renderer.copyTextureToTexture(target.depthTexture,depth)
      fixed.traverse(o=>{
        if(o.castShadow){casters.push(o);o.castShadow=false}
      })
      baked=true
    }
    // copyTextureToTexture unbinds its read and draw framebuffers.
    renderer.setRenderTarget(target)
  }
  return fixed
}
