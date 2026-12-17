import {wind,windGLSL} from './wind.js'
import * as T from 'three'
import {mesh,group,ring,beam,cylinder,lathe,rnd} from './geometry.js'
import {chipped} from './terrain.js'
import {noise} from './shaders.js'

function fuel(g,m,time){
  const fuel=m.charcoal
  fuel.color.set(0x736d69)
  fuel.normalScale.setScalar(.92)
  fuel.onBeforeCompile=s=>{
    s.uniforms.time=time
    s.vertexShader='varying vec3 place;\n'+s.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 localP=vec4(transformed,1.);
      #ifdef USE_INSTANCING
       localP=instanceMatrix*localP;
      #endif
      place=(modelMatrix*localP).xyz-vec3(2.49,.94,-3.86);`)
    s.fragmentShader=noise+'\nvarying vec3 place;uniform float time;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
      vec2 uvCoal=place.xz+place.y*vec2(.91,1.6);
      float ember=(.69*n2(uvCoal*17.+.09*sin(time+place.z*23.))+.31*n2(uvCoal*49.));
      float heat=smoothstep(.27,.93,.52+ember-1.16*length(place.xz)-4.*(place.y+.087));
      float grain=diffuseColor.r/max(.001,diffuse.r);
      float crack=1.-smoothstep(.0015,.011,grain);
      float ash=smoothstep(.021,.125,grain)*smoothstep(.24,.69,ember);
      diffuseColor.rgb*=.35+.65*ash;
      float powder=smoothstep(.48,.75,n2(uvCoal*27.)*.69+.31*n2(uvCoal*107.));
      float flake=powder*smoothstep(.01,.095,grain)*(1.-.7*heat);
      diffuseColor.rgb+=vec3(.077,.074,.071)*ash+vec3(.26,.245,.22)*flake;
      crack=max(crack,.68*(1.-smoothstep(.018,.057,abs(n2(uvCoal*31.)-.47)))*powder);
      float glow=heat*(.008+2.84*crack+.135*heat*heat)*(.89+.11*sin(6.4*time+26.*place.x+ember*2.));
      totalEmissiveRadiance+=vec3(1.,.014+.106*heat,.001)*glow;
      totalEmissiveRadiance+=vec3(.76,.164,.004)*pow(heat*crack,5.);
    `).replace('#include <opaque_fragment>',`
      outgoingLight=mix(totalEmissiveRadiance,outgoingLight,.34);
      outgoingLight+=vec3(.205,.154,.127)*flake;
      #include <opaque_fragment>`)
  }
  // A continuous ember bed below the broken, partially ashed wood.
  lathe(g,fuel,0,0,0,[[0,.694],[.20,.705],[.304,.756],[.386,.84],[.283,.874],[.15,.91],[0,.917]],64)
  const pieces=Array.from({length:13},(_,i)=>{
    const geo=chipped(2.36*i,3+i%3,.51+.063*(i%4))
    const uv=geo.attributes.uv,a=rnd(),b=rnd()
    for(let k=0;k<uv.count;k++)uv.setXY(k,a+.69*uv.getX(k),b+.57*uv.getY(k))
    return geo
  })
  for(let row=0;row<5;row++){
    const count=[5,11,17,25,34][row]
    for(let i=0;i<count;i++){
      const a=2*Math.PI*(i+rnd(-.28,.28))/count
      const r=.034+.070*row+rnd(-.014,.014)
      const s=rnd(.038,.065)*(1.04-.48*r)
      const o=mesh(g,pieces[(row*7+i)%13],fuel,r*Math.cos(a),.941-.27*r+rnd(-.017,.018),r*Math.sin(a))
      o.scale.set(s*rnd(.62,1),s*rnd(.72,1.16),s*rnd(1.12,2.06))
      o.rotation.set(rnd(-.56,.56),-a+rnd(-.79,.79),rnd(-.8,.8),'YXZ')
    }
  }
  // Crumbs occupy a few pixels even from the rim. Keep the larger embers detailed.
  const crumbs=pieces.map((p,i)=>{
    const g=chipped(2.36*i,1,.57)
    const uv=g.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setXY(j,.29*uv.getX(j)+i*.31,.25*uv.getY(j)+i*.76)
    return g
  })
  for(let i=0;i<140;i++){
    const r=Math.sqrt(rnd())*.326,a=rnd(0,6.28),s=rnd(.009,.026)
    const o=mesh(g,crumbs[i%13],fuel,r*Math.cos(a),.96-.231*r+rnd(-.019,.019),r*Math.sin(a))
    o.scale.set(s,s*.55,s*1.46)
    o.rotation.set(a,5*r,a*2)
  }
}

// Integrate a rising turbulent volume along the actual viewing direction.
// Random density is trilinearly interpolated in hardware and reused every frame.
function flames(scene,time,pulse){
  const N=48,field=new Uint8Array(4*N**3)
  for(let k=0;k<field.length;k++)field[k]=rnd(0,256)
  const noise3=new T.Data3DTexture(field,N,N,N)
  noise3.format=T.RGBAFormat
  noise3.minFilter=noise3.magFilter=T.LinearFilter
  noise3.wrapS=noise3.wrapT=noise3.wrapR=T.RepeatWrapping
  noise3.needsUpdate=true
  const mat=new T.ShaderMaterial({
    uniforms:{...wind.uniforms,time,pulse,field:{value:noise3}},transparent:true,depthWrite:false,
    vertexShader:`varying vec3 start;
      void main(){start=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:windGLSL+`
      varying vec3 start;
      uniform mat4 modelMatrix;
      uniform highp sampler3D field;
      uniform float time,pulse;
      vec4 n(vec3 p){return texture(field,p/48.)-.5;}
      void main(){
        vec3 dir=normalize(start+modelMatrix[3].xyz-cameraPosition);
        vec3 exitDist=(vec3(.347,.358,.304)-sign(dir)*start)/max(abs(dir),vec3(.00001));
        float stepLen=min(exitDist.x,min(exitDist.y,exitDist.z))/23.;
        vec3 col=vec3(0.);
        float alpha=0.;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec3 p=start+dir*stepLen*jitter;
        for(int j=0;j<23;j++){
          float y=(p.y+.358)/(.716*(.4+.60*pulse));
          vec3 q=p*vec3(8.8,4.52,8.8)-vec3(0.,time*3.73,0.);
          vec4 flow=n(q),fine=n(q*2.9);
          vec2 warp=flow.xy+.21*fine.xy;
          vec2 xz=p.xz+(y+.31)*warp*.221;
          xz-=windFrame.xy*y*y*(.079+.153*windFrame.z);
          xz.x+=y*.041*sin(y*10.-time*4.2);
          // Separate tongues are thin luminous sheets with darker hollow centres.
          float a=length(xz-vec2(.08,.015)+.036*sin(vec2(7.,3.)*y+time*3.5));
          float b=length(xz+vec2(.087,-.069)+.039*sin(vec2(-3.,9.)*y-time*4.1));
          float c=length(xz+vec2(.053,.092)+.048*cos(vec2(5.,-8.)*y-time*4.6));
          float shape=max(max(.092-.139*y-a,.076-.181*y-b),.073-.193*y-c);
          shape+=.038*flow.z+.034*fine.z+.011*fine.w;
          float core=smoothstep(-.004,.031,shape);
          float edge=1.-smoothstep(.001,.014,abs(shape-.003));
          float w=smoothstep(.071,.168,y)*(1.-smoothstep(.56,.89,y));
          w*=1.-smoothstep(.74,.996,max(abs(p.x)/.347,abs(p.z)/.304));
          float d=(core*1.06+edge*9.85)*w*stepLen;
          float hot=core*(1.-smoothstep(.19,.58,y));
          vec3 light=vec3(2.22,.105,.002)+edge*vec3(1.49,.291,.006)
            +hot*vec3(1.68,.72,.043);
          light*=pulse;
          col+=(1.-alpha)*light*d;
          alpha+=(1.-alpha)*d;
          p+=stepLen*dir;
        }
        gl_FragColor=vec4(col/max(alpha,.0001),alpha);
      }`
  })
  const fire=mesh(scene,new T.BoxGeometry(.694,.716,.608),mat,2.49,1.211,-3.86)
  fire.renderOrder=2
  // At close range integrate the soft flame in a smaller buffer. Its shell
  // still depth-tests at native resolution. Reflections use the original volume.
  const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const viewport={value:new T.Vector2()}
  const composite=new T.ShaderMaterial({
    transparent:true,depthWrite:false,premultipliedAlpha:true,
    uniforms:{plume:{value:rt.texture},viewport},
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D plume;
      uniform vec2 viewport;
      void main(){gl_FragColor=texture2D(plume,gl_FragCoord.xy/viewport);}`
  })
  const volume=new T.Mesh(fire.geometry,mat)
  volume.position.copy(fire.position)
  const aim=new T.Vector3(),toFire=new T.Vector3()
  return (renderer,camera)=>{
    fire.material=mat
    if(!renderer)return
    toFire.subVectors(fire.position,camera.position)
    if(toFire.lengthSq()>5.3 || toFire.dot(camera.getWorldDirection(aim))<.01)return
    renderer.getDrawingBufferSize(viewport.value)
    rt.setSize(Math.ceil(viewport.value.x*.43),Math.ceil(viewport.value.y*.43))
    const oldAlpha=renderer.getClearAlpha()
    renderer.setRenderTarget(rt)
    renderer.setClearAlpha(0)
    renderer.render(volume,camera)
    renderer.setClearAlpha(oldAlpha)
    fire.material=composite
  }
}
// Sparse embers travel with the plume. Derive each trajectory from the
// vertex ID so particle effects never consume the scene's placement RNG.
function sparks(scene,time){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(18*3),3))
  const material=new T.ShaderMaterial({
    uniforms:{...wind.uniforms,time},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:windGLSL+`
      uniform float time;
      varying float strength;
      void main(){
        float i=float(gl_VertexID)+.5;
        float seed=fract(i*.618034);
        float age=fract(time*(.268+.19*seed)+seed);
        float rise=age*(1.66+.4*cos(i*35.));
        float x=.137*sin(i*3.41)+rise*.059*cos(time*4.+i);
        vec3 p=position+vec3(x,rise+.023*sin(i*17.),.143*cos(i*4.31)+.04*sin(time*4.+i));
        p.xz+=rise*windFrame.xy*(.117+.287*windFrame.z);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((5.+seed*4.)/max(.12,-view.z),1.3,9.);
        strength=smoothstep(.0,.078,age)*(1.-smoothstep(.107,.431,age));
        strength*=.83+.17*sin(time*15.+i);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 d=(gl_PointCoord-.5)*vec2(2.8,1.84);
        float a=1.-smoothstep(.09,.96,length(d));
        gl_FragColor=vec4(3.1,.51,.018,strength*a);
      }`
  })
  const dots=new T.Points(geometry,material)
  dots.position.set(2.49,.947,-3.86)
  dots.frustumCulled=false
  dots.renderOrder=4
  scene.add(dots)
}
// Aperiodic value noise, independent of render rate and the model RNG.
function flickerNoise(t){
  const at=i=>{
    const hash=Math.sin(73.4596*i+59.211)*14573.416
    return 2*(hash-Math.floor(hash))-1
  }
  const i=Math.floor(t),f=t-i
  return T.MathUtils.lerp(at(i),at(i+1),f*f*(3-2*f))
}
export function brazier(scene,root,m,contact,time){
  const g=group(root,2.49,0,-3.86)
  const section=[[0,.64],[.169,.65],[.213,.664],[.279,.687],[.313,.709],[.36,.752],[.404,.813],[.437,.874],[.449,.893],[.434,.895],[.413,.862],[.389,.81],[.337,.753],[.292,.72],[.191,.692],[0,.68]]
  const shell=lathe(g,m.iron,0,0,0,section,96)
  function hammer(part){
    const p=part.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const a=Math.atan2(part===shell?p.getZ(i):-p.getY(i),p.getX(i))
      const d=.003*Math.sin(7*a)+.0019*Math.sin(16*a)-.008*Math.max(0,Math.cos(a-.83))**35
      const y=part===shell?p.getY(i):part.position.y
      if(part===shell)p.setY(i,y+d*T.MathUtils.smoothstep(y,.74,.88))
      else p.setZ(i,p.getZ(i)+d*T.MathUtils.smoothstep(y,.74,.88))
    }
    part.geometry.computeVertexNormals()
  }
  hammer(shell)
  for(const [y,r,t] of [[.894,.444,.013],[.865,.435,.005],[.828,.412,.006],[.679,.265,.017]])
    hammer(ring(g,m.iron,0,y,0,r,t,false,96))
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9
    const knot=group(g,0,0,0,a)
    cylinder(knot,m.iron,0,.849,.425,.012,.018,.009,14).rotation.x=1.09
  }
  for(let i=0;i<3;i++){
    const a=i*2.0944-.91
    const leg=group(g,0,0,0,a)
    beam(leg,m.iron,[0,-.035,.47],[0,.725,.281],.026,.042,20)
    for(const h of [.06,.528,.574,.619])ring(leg,m.iron,0,h,.46-.247*h,.027+.02*h,.008)
    cylinder(leg,m.iron,0,.014,.465,.048,.043,.038,24)
    ring(leg,m.iron,0,.782,.463,.065,.011,true,40)
    cylinder(leg,m.iron,0,.846,.444,.025,.071,.02,24).rotation.x=1.21
    contact(2.49+.47*Math.sin(a),-3.86+.47*Math.cos(a),.29,.27)
  }
  contact(2.49,-3.86,1.6,1.25)
  fuel(g,m,time)
  const pulse={value:1}
  const prepare=flames(scene,time,pulse)
  sparks(scene,time)
  const fire=new T.PointLight(0xff651d,4.12,5.5,1.78)
  fire.position.set(2.49,1.22,-3.86)
  scene.add(fire)
  return {prepare,fire,update(t){
    const flicker=.081*flickerNoise(5.2*t)+.043*flickerNoise(12.6*t+24)
      +.025*flickerNoise(20.5*t-57)+.032*(wind.gust-.5)
    pulse.value=1+flicker
    fire.intensity=4.46*pulse.value
  }}
}
