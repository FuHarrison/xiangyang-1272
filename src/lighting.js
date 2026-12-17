import {wind,windGLSL} from './wind.js'
import * as T from 'three'
import {optics} from './cinema.js'
import { ssao } from './occlusion.js'
import { noise } from './shaders.js'
import { V } from './geometry.js'

const sun=V(-.263,.335,-1).normalize()
function atmosphere(){
  return new T.Mesh(new T.SphereGeometry(80,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{...wind.uniforms,sun:{value:sun}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:windGLSL+noise+`
      varying vec3 ray;
      uniform vec3 sun;
      void main(){
        vec3 r=normalize(ray);
        float a=length(r-sun),h=max(r.y,0.);
        vec2 uv=r.xz*vec2(2.67,2.58)/(h+.123);
        vec2 advection=windFrame.xy*windFrame.w*.029;
        uv-=advection;
        uv+=.19*vec2(fractal(uv*4.1+advection*.34),fractal(uv*3.7+3.-advection*.39));
        float flecks=fractal(uv*6.6-advection*.45)*.71+.29*fractal(uv*17.+advection*.61);
        float clouds=fractal(uv*1.32+flecks*.34);
        float softness=smoothstep(.25,.68,clouds*.71+.29*flecks);
        vec3 sky=mix(vec3(1.52,.431,.129),vec3(.119,.259,.52),smoothstep(.19,.705,h));
        vec3 vapour=mix(vec3(.334,.164,.172),vec3(1.65,.614,.297),smoothstep(.34,.76,flecks));
        float rim=smoothstep(.48,.84,softness)*(1.-smoothstep(.8,.99,softness));
        float beam=exp(-a*4.45);
        float veil=cloudCover*beam;
        softness=mix(softness,.87,veil*.31);
        vapour+=vec3(1.,.64,.31)*beam*(.27+(1.55+.51*veil)*rim);
        sky=mix(sky,vapour,.72*softness);
        sky=mix(sky,vec3(1.79,.507,.107),beam*.29);
        sky+=vec3(1.,.36,.041)*(.041/(.077+a*2.)+4.12*exp(-a*53.)*(1.16-.35*veil));
        sky+=vec3(20.,16.,8.)*(1.-.39*veil)*(1.-smoothstep(.013,.016,a));
        sky=mix(vec3(.115,.080,.068),sky,smoothstep(-.15,.12,r.y));
        gl_FragColor=vec4(sky,1.);
      }`
  }))
}
export function lighting(renderer,scene){
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.3
  scene.fog=new T.FogExp2(0xb5a39b,.0116)
  const sky=atmosphere(),dome=new T.Scene()
  // Let opaque walls and roof silhouettes write depth first. The full
  // procedural cloud shader then runs only through gaps in the skyline.
  sky.renderOrder=1000
  dome.add(sky)
  const pmrem=new T.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(dome,0,.1,100,{size:128}).texture
  pmrem.dispose()
  scene.environmentIntensity=.259
  scene.add(sky)
  const key=new T.DirectionalLight(0xffc07c,6.8)
  key.target.position.set(0,2.8,-14)
  key.position.copy(key.target.position).addScaledVector(sun,57)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-16,right:16,top:15,bottom:-11,near:2,far:92})
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=.027
  key.shadow.bias=-.00017
  key.shadow.radius=2.2
  key.shadow.camera.updateProjectionMatrix()
  scene.add(key,key.target,new T.HemisphereLight(0xd0e4ff,0xceae97,1.24))
  const fill=new T.DirectionalLight(0xffd3aa,.65)
  fill.position.set(7,4,-2)
  scene.add(fill)
  const blue=new T.DirectionalLight(0xc6ddff,.91)
  blue.position.set(-4,8,6)
  scene.add(blue)
  // Broad warm bounce off the wet paving into the shaded wooden arcade.
  const bounce=new T.PointLight(0xffc78b,11.4,6.3,1.75)
  bounce.position.set(-1.14,2.12,-4.79)
  scene.add(bounce)
  // Share one shadow update between the reflection and the main camera.
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  return key
}
export function reflections(){
  const rt=new T.WebGLRenderTarget(768,432,{type:T.HalfFloatType})
  const camera=new T.PerspectiveCamera()
  const uniforms={reflection:{value:rt.texture},reflectionMatrix:{value:new T.Matrix4()}}
  let lastTime=-2,refreshed=false
  const previous=new T.Vector3(),rotation=new T.Quaternion(),projection=new T.Matrix4()
  return {uniforms,draw(renderer,scene,eye,street,t){
    // The ground pass already refreshed the view matrix and checked the
    // road bounds. Only that surface samples this reflection.
    if(!street.inView){lastTime=-2;refreshed=false;return}
    // Reproject the most recent world-space reflection between refreshes.
    // Fast pans and large translations refresh immediately to protect the edges.
    // Avoid consecutive full mirror passes after a slow frame. The road's
    // wind and impact normals still animate every frame. Refresh immediately
    // on larger movements so a fast turn cannot expose missing coverage.
    if((refreshed||t-lastTime<.033) && projection.equals(eye.projectionMatrix)
      && previous.distanceToSquared(eye.position)<.005 && rotation.angleTo(eye.quaternion)<.068){
      refreshed=false
      return
    }
    refreshed=true
    projection.copy(eye.projectionMatrix)
    rotation.copy(eye.quaternion)
    previous.copy(eye.position)
    lastTime=t
    camera.copy(eye)
    camera.layers.set(0)
    camera.position.y=-camera.position.y-.013
    camera.rotation.x*=-1
    camera.rotation.z*=-1
    camera.updateMatrixWorld()
    uniforms.reflectionMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    // Only the part above the reflected horizon reaches the road. Keep
    // a guard band for ripples and for reprojection during camera motion.
    const horizon=.5+.5*Math.tan(eye.rotation.x)*eye.projectionMatrix.elements[5]
    const row=T.MathUtils.clamp(Math.floor((horizon-.09)*rt.height),0,rt.height-1)
    rt.scissor.set(0,row,rt.width,rt.height-row)
    rt.scissorTest=true
    street.visible=false
    renderer.setRenderTarget(rt)
    renderer.render(scene,camera)
    street.visible=true
  }}
}
// Gate the low-resolution bloom by both hue and radiance, leaving the
// shadowed window lattice crisp. Apply ACES only after linear accumulation.
export function finish(renderer,scene,camera,sunlight,impacts,focus){
  const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4})
  hdr.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const blur=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const air=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false})
  const shadowDepth={value:null},radiance={value:1}
  const flat=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const quad=new T.PlaneGeometry(2,2)
  const sunUv=new T.Vector3(),hotAir=new T.Vector3()
  const screen=new T.Vector2()
  const viewScale=new T.Vector2(),clipPlanes=new T.Vector2(camera.near,camera.far)
  function pass(fragmentShader){
    return new T.Mesh(quad,new T.ShaderMaterial({
      uniforms:{...wind.uniforms,focus:{value:focus},impacts,hotAir:{value:hotAir},shadowDepth,radiance,eyeWorld:{value:camera.matrixWorld},toSun:{value:sun},
        shadowSpace:{value:sunlight.shadow.matrix},airLight:{value:air.texture},viewScale:{value:viewScale},clipPlanes:{value:clipPlanes},
        depthMap:{value:hdr.depthTexture},source:{value:hdr.texture},glow:{value:blur.texture},sunUv:{value:sunUv},size:{value:screen}},
      vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'varying vec2 st; uniform sampler2D source;uniform vec2 size;\n'+fragmentShader
    }))
  }
  // Pack ambient occlusion into the bloom buffer alpha at half resolution.
  const extract=pass(`
    ${ssao}
   void main(){
     vec3 sum=vec3(0.);
     for(int i=0;i<8;i++){
       float a=float(i)*2.4;
       vec3 c=texture2D(source,st+vec2(cos(a),sin(a))*sqrt(float(i))*3./size).rgb;
       sum+=min(c,vec3(4.))*smoothstep(1.45,2.9,c.r)*smoothstep(1.7,2.5,c.r/(c.g+.02));
     }
     // The AO factor remains local. Diffuse colour can spread softly.
     vec3 bounce;
     float shade=ao(st,bounce);
     gl_FragColor=vec4(sum/8.+bounce,shade);
   }`)
  // Integrate single scattering in the same light frustum used by the
  // animated shadow casters. A stable pixel jitter avoids crawling bands.
  const shafts=pass(`
    ${windGLSL}
    ${noise}
    uniform highp sampler2DShadow shadowDepth;
    uniform sampler2D depthMap;
    uniform mat4 eyeWorld,shadowSpace;
    uniform vec2 viewScale,clipPlanes;
    uniform vec3 toSun;
    uniform float radiance;
    void main(){
      float z=clipPlanes.x/(1.-textureLod(depthMap,st,0.).r*(1.-clipPlanes.x/clipPlanes.y));
      vec3 viewDir=mat3(eyeWorld)*vec3((2.*st-1.)*viewScale,-1.);
      float reach=min(length(viewDir)*z,35.);
      vec3 ray=normalize(viewDir);
      vec3 eye=eyeWorld[3].xyz;
      vec3 start=(shadowSpace*vec4(eye,1.)).xyz;
      vec3 end=mat3(shadowSpace)*ray*reach;
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      float lit=0.;
      const int steps=28;
      for(int i=0;i<steps;i++){
        float f=(float(i)+jitter)/float(steps);
        vec3 s=start+end*f;
        float h=eye.y+ray.y*reach*f;
        float density=1.-smoothstep(3.5,12.5,h);
        float edge=smoothstep(.0,.037,min(.5-abs(s.x-.5),.5-abs(s.y-.5)));
        lit+=density*edge*texture(shadowDepth,s)*(1.-.38*f);
      }
      float mu=max(0.,dot(ray,toSun));
      float phase=.00035+.0078*pow(mu,8.)+.0109*pow(mu,65.);
      float integral=lit*reach*(1./float(steps))*radiance*phase;
      // Integrate a shallow layer over the damp street. Work at one third
      // resolution and share the bilateral reconstruction with the shafts.
      float haze=0.;
      vec2 drift=windFrame.xy*windFrame.w*.28;
      for(int j=0;j<7;j++){
        float f=(float(j)+jitter)/7.;
        vec3 p=eye+ray*(f*reach);
        float layer=(1.-smoothstep(.17,2.65,p.y))*smoothstep(-.12,.17,p.y);
        layer*=smoothstep(1.,19.,-p.z)*(1.-smoothstep(3.,5.6,abs(p.x)));
        if(layer>.001){
          vec2 q=(p.xz-drift)*vec2(.34,.26)+p.y*.29;
          float vapour=.72*n2(q)+.28*n2(q*2.8+drift*.18);
          float light=texture(shadowDepth,start+end*f);
          haze+=layer*smoothstep(.3,.73,vapour)*(.44+light*.78);
        }
      }
      gl_FragColor=vec4(integral,min(40.,z),min(.27,haze*reach*.00365),0.);
    }`)
  const combine=pass(`
    ${windGLSL}
    uniform vec2 viewScale;
    uniform vec3 hotAir;
    uniform sampler2D glow,airLight;
    uniform sampler2D depthMap;
    uniform vec2 clipPlanes;
    uniform vec3 sunUv;
    ${optics}
    void main(){
      vec2 sourceUv=st;
      // Project the hot column into the view, rejecting pixels closer than
      // the air. The depth, AO and UI remain undistorted.
      if(hotAir.z<-.15 && hotAir.z>-6.){
        vec2 metres=(st-.5)*2.*viewScale*(-hotAir.z)-hotAir.xy;
        float footprint=dot(metres*vec2(4.3,2.65),metres*vec2(4.3,2.65));
        if(footprint<1.){
          float d=clipPlanes.x/(1.-textureLod(depthMap,st,0.).r*(1.-clipPlanes.x/clipPlanes.y));
          float flow=metres.y*30.-windClock*6.32;
          float f=sin(flow*1.62+metres.x*31.)+.46*sin(flow*.73-metres.x*57.);
          float fade=smoothstep(.035,.23,d+hotAir.z)*(1.-footprint)*(1.-footprint);
          sourceUv+=fade*vec2(f,.53*cos(flow+f))*min(2.36,3.67/(-hotAir.z))/size;
        }
      }
      vec4 hdr=texture2D(source,sourceUv);
      float z=depthAt(st);
      vec3 col=hdr.rgb;
      vec2 texel=1./size;
      vec3 east=texture2D(source,sourceUv+vec2(texel.x,0.)).rgb;
      vec3 west=texture2D(source,sourceUv-vec2(texel.x,0.)).rgb;
      vec3 north=texture2D(source,sourceUv+vec2(0.,texel.y)).rgb;
      vec3 south=texture2D(source,sourceUv-vec2(0.,texel.y)).rgb;
      vec3 neighbours=.25*(east+west+north+south);
      float edge=length(col-neighbours)/(.047+length(neighbours));
      col=mix(col,neighbours,.39*smoothstep(.39,1.4,edge));
      col=wetReflection(col,1.-hdr.a,z);
      if(focus.x>.001)col=rackFocus(col,z);
      vec3 halo=vec3(0.);
      for(int i=0;i<8;i++){
        float a=float(i)*2.4;
        halo+=texture2D(glow,st+vec2(cos(a),sin(a))*float(i)*2.7/size).rgb;
      }
      float occlusion=texture2D(glow,st).a;
      float protectedLight=max(smoothstep(1.1,3.,col.r),smoothstep(11.,43.,z)*.48);
      col*=mix(occlusion,1.,protectedLight);
      col+=halo*.027;
      vec2 off=(st-sunUv.xy)*vec2(size.x/size.y,1.);
      float r=length(off);
      // Resolve the light buffer against the full-resolution surface depth.
      float scatter=0.,weight=0.,haze=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec3 data=texture2D(airLight,st+vec2(float(x),float(y))*texel*2.63).rgb;
        float diff=(data.y-min(z,40.))/(.17+.079*min(z,40.));
        float w=1./(1.+diff*diff+float(x*x+y*y)*.47);
        scatter+=data.x*w;haze+=data.z*w;weight+=w;
      }
      col=mix(col,vec3(.39,.294,.238),haze/max(weight,.58));
      col+=vec3(1.,.466,.145)*scatter/max(weight,.58);
      if(sunUv.z>.0 && r<.85){
        float visible=0.;
        for(int i=0;i<5;i++){
          vec2 disk=vec2(cos(float(i)*2.4),sin(float(i)*2.4))*.004;
          visible+=step(.99998,textureLod(depthMap,sunUv.xy+disk,0.).r)*.2;
        }
        float haloSun=visible*(.52*exp(-r*32.)+.054*exp(-r*8.5));
        col+=vec3(1.,.423,.114)*haloSun*sunUv.z;
        vec2 center=(sunUv.xy-.5)*vec2(size.x/size.y,1.);
        col+=lensLight(off,center,r)*visible*sunUv.z*(1.-.48*cloudCover)*(1.-smoothstep(.66,.85,r));
      }
      col*=1.-.49*pow(length(st-.5),2.);
      float peak=max(col.r,max(col.g,col.b));
      col*=.99/(1.+.052*max(0.,peak-1.18));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb=duskGrade(gl_FragColor.rgb);
      gl_FragColor.rgb+=.012*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
    }`)
  return {
    resize(w,h){screen.set(w,h);hdr.setSize(w,h);air.setSize(Math.ceil(w/3),Math.ceil(h/3));blur.setSize(Math.ceil(w/2),Math.ceil(h/2))},
    draw(){
      renderer.setRenderTarget(hdr)
      renderer.render(scene,camera)
      hotAir.set(2.49+.055*wind.x*wind.gust,1.526,-3.86).applyMatrix4(camera.matrixWorldInverse)
      sunUv.copy(sun).applyQuaternion(camera.quaternion.clone().invert())
      const visible=sunUv.z<0
      sunUv.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5)
      const margin=Math.min(sunUv.x,1-sunUv.x,sunUv.y,1-sunUv.y)
      sunUv.z=visible?T.MathUtils.smoothstep(margin,.001,.035):0
      viewScale.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
      shadowDepth.value=sunlight.shadow.map.depthTexture
      radiance.value=wind.light*(1.15-.31*wind.cloud)
      renderer.setRenderTarget(air);renderer.render(shafts,flat)
      renderer.setRenderTarget(blur);renderer.render(extract,flat)
      renderer.setRenderTarget(null);renderer.render(combine,flat)
    }
  }
}
