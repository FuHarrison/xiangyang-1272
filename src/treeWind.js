import * as T from 'three'
import {wind,windGLSL} from './wind.js'

// The branch envelope is shared by bark, leaf stems and both shadow passes.
// Flex increases down each ramification. Leaves also pivot about the petiole.
const sway=windGLSL+`
  attribute vec2 flexibility;
  vec3 branchOffset(vec3 anchor){
    float gust=windFrame.z;
    vec2 downwind=windFrame.xy;
    float s=windFrame.w*2.27-dot(anchor.xz,downwind)*1.73+anchor.y*.73;
    float lean=.17+.83*gust+(.11+.19*gust)*sin(s)+.088*sin(2.1*s+.41*anchor.z);
    vec2 deflection=downwind*lean+vec2(downwind.y,-downwind.x)*sin(s*.86+anchor.x)*.19;
    return vec3(deflection.x,.14*sin(s+1.3)-.13*lean,deflection.y)*flexibility.x;
  }
  float flutter(){
    float phase=flexibility.y;
    return step(.001,flexibility.x)*(.09+.27*windFrame.z)*(sin(6.9*windClock+phase)+.43*sin(11.72*windClock-phase*.8));
  }
`
function rig(material,leaf){
  material.customProgramCacheKey=()=>leaf?'elm-leaf':'elm-branch'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,wind.uniforms)
    const project=T.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix',`
      mvPosition.xyz += bend;
      mvPosition = modelViewMatrix`)
    const world=T.ShaderChunk.worldpos_vertex.replace('worldPosition = modelMatrix',`
      worldPosition.xyz += bend;
      worldPosition = modelMatrix`)
    shader.vertexShader=sway+shader.vertexShader
      .replace('#include <project_vertex>',project)
      .replace('#include <worldpos_vertex>',world)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        ${leaf?`vec3 bend=branchOffset(instanceMatrix[3].xyz);
          float angle=flutter();
          transformed.yz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*transformed.yz;`
          :'vec3 bend=branchOffset(position);'}
      `)
    if(leaf){
      shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float tilt=flutter();
        objectNormal.yz=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*objectNormal.yz;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Warm transmission through the leaves nearest the skyline.
        vec3 sunView=mat3(viewMatrix)*normalize(vec3(-.263,.335,-1.));
        float rim=pow(max(0.,dot(-normalize(vViewPosition),sunView)),4.);
        outgoingLight+=diffuseColor.rgb*vec3(.94,.64,.22)*(.095+.435*rim);
        #include <opaque_fragment>`)
    }
  }
  return material
}

export function animateTree(mesh,leaf=false){
  mesh.castShadow=mesh.receiveShadow=true
  rig(mesh.material,leaf)
  mesh.customDepthMaterial=rig(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}),leaf)
  mesh.computeBoundingSphere?.()
  const bounds=mesh.boundingSphere??mesh.geometry.boundingSphere
  if(bounds)bounds.radius+=.4
  return mesh
}
