import * as T from 'three'

// Record the underside of the existing meshes just once. In this camera's
// frame horizontal is +X, vertical is +Z and depth is height above the street.
export function groundOcclusion(renderer,scene,street){
  const width=1024,height=3072
  const camera=new T.OrthographicCamera(-6,6,18,-18,.01,1.21)
  camera.position.set(0,-.15,-11)
  camera.up.set(0,0,1)
  camera.lookAt(0,0,-11)
  const floor=new T.WebGLRenderTarget(width,height)
  floor.depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType)
  const silhouette=new T.MeshBasicMaterial({side:T.DoubleSide})
  const oldTarget=renderer.getRenderTarget(),oldOverride=scene.overrideMaterial
  const shadows=renderer.shadowMap.enabled
  const hidden=[street]
  scene.traverse(o=>{
    if(o.isMesh && o.visible && (o.material.transparent||o.material.isShaderMaterial))hidden.push(o)
  })
  try{
    for(const o of hidden)o.visible=false
    renderer.shadowMap.enabled=false
    renderer.setRenderTarget(floor)
    scene.overrideMaterial=silhouette
    renderer.render(scene,camera)
  }finally{
    for(const o of hidden)o.visible=true
    scene.overrideMaterial=oldOverride
    renderer.shadowMap.enabled=shadows
    renderer.setRenderTarget(oldTarget)
    silhouette.dispose()
  }

  // Two blur widths retain narrow feet and build up a soft penumbra under
  // larger props. Store light loss only, independent of the camera and sun.
  const mask=()=>new T.WebGLRenderTarget(width,height,{format:T.RedFormat,depthBuffer:false})
  const first=mask(),second=mask()
  const shader=new T.ShaderMaterial({
    uniforms:{src:{value:floor.depthTexture},stepUv:{value:new T.Vector2()},stage:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform vec2 stepUv;
      uniform int stage;
      uniform sampler2D src;
      void main(){
        if(stage==0){
          float height=max(.0,texture2D(src,v).r*1.20-.14);
          gl_FragColor=vec4(exp(-height*6.8)*(1.-smoothstep(.52,.97,height)));
          return;
        }
        vec2 sum=vec2(0.),weight=vec2(0.);
        for(int i=-14;i<=14;i++){
          float x=float(i);
          vec2 w=exp(-x*x*vec2(.15,.0105));
          sum+=texture2D(src,v+stepUv*x).rr*w;
          weight+=w;
        }
        gl_FragColor=vec4(dot(sum/weight,vec2(.58,.42)));
      }`
  })
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),shader)
  screen.frustumCulled=false
  for(let stage=0;stage<3;stage++){
    shader.uniforms.stage.value=stage
    shader.uniforms.stepUv.value.set(stage===1?1/width:0,stage===2?1/height:0)
    renderer.setRenderTarget(stage===1?second:first)
    renderer.render(screen,camera)
    shader.uniforms.src.value=stage===1?second.texture:first.texture
  }
  renderer.setRenderTarget(oldTarget)
  floor.dispose();second.dispose();shader.dispose();screen.geometry.dispose()
  return first.texture
}

// Reconstruct the view-space surface from depth. Use the nearer side of a
// discontinuity to keep silhouettes from shading unrelated distant surfaces.
export const ssao=/* glsl */`
  uniform sampler2D depthMap;
  uniform vec2 viewScale, clipPlanes;
  vec3 eyePoint(vec2 uv){
    float d=textureLod(depthMap,uv,0.).x;
    float z=clipPlanes.x/(1.-d*(1.-clipPlanes.x/clipPlanes.y));
    return vec3((uv*2.-1.)*viewScale,-1.)*z;
  }
  vec3 slope(vec3 a,vec3 b){
    return abs(a.z)<abs(b.z)?a:b;
  }
  uniform mat4 eyeWorld;
  uniform vec3 toSun;
  // Short screen-space shadow rays complement the 2048 sun map at contact.
  float contact(vec3 p,vec3 n){
    vec3 light=transpose(mat3(eyeWorld))*toSun;
    if(-p.z>12. || dot(n,light)<.025)return 1.;
    float shade=0.;
    for(int i=1;i<=6;i++){
      float span=.005*float(i*i);
      vec3 q=p+n*(.0035-.0005*p.z)+light*span;
      vec2 uv=.5-.5*q.xy/(q.z*viewScale);
      if(any(greaterThan(abs(uv-.5),vec2(.497))))break;
      float diff=eyePoint(uv).z-q.z;
      float hit=smoothstep(.003,.012,diff)*(1.-smoothstep(.028,.086,diff));
      shade=max(shade,hit*(1.-span*4.));
    }
    return 1.-.28*shade*(1.-smoothstep(6.,12.,-p.z));
  }
  float ao(vec2 uv,out vec3 bounce){
    bounce=vec3(0.);
    vec2 pixel=1./size;
    uv=(floor(uv*size)+.5)*pixel;
    vec3 p=eyePoint(uv);
    float z=-p.z;
    if(z>=48.)return 1.;
    vec3 dx=slope(eyePoint(uv+vec2(pixel.x,0.))-p,p-eyePoint(uv-vec2(pixel.x,0.)));
    vec3 dy=slope(eyePoint(uv+vec2(0.,pixel.y))-p,p-eyePoint(uv-vec2(0.,pixel.y)));
    vec3 n=normalize(cross(dx,dy));
    float radius=mix(.35,.74,smoothstep(2.,15.,z));
    float scale=clamp(radius*size.y/(2.*viewScale.y*z),5.,72.);
    float occ=0.;
    for(int i=0;i<16;i++){
      float f=(float(i)+.5)/16.;
      float angle=float(i)*2.39996323;
      vec2 offset=vec2(cos(angle),sin(angle))*(1.5+f*f*scale);
      vec3 delta=eyePoint(uv+offset*pixel)-p;
      float len2=max(1e-7,dot(delta,delta));
      float horizon=(dot(n,delta)-(.0016+.00019*z))*inversesqrt(len2);
      float fade=max(0.,1.-len2/(radius*radius));
      float weight=max(0.,horizon-.076)*fade*fade;
      occ+=weight;
      // Gather radiance only from nearby faces above the local horizon.
      // Clip direct emitters to keep the diffuse return below bloom.
      if(i%4==3){
        vec3 incoming=textureLod(source,uv+offset*pixel,0.).rgb;
        bounce+=min(incoming,vec3(.62))*weight*.24;
      }
    }
    return max(.39,exp(-.265*occ)*contact(p,n));
  }`
