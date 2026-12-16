// Reconstruct in metres in the main camera. All colours stay linear until ACES.
export const optics=/* glsl */`
  uniform mat4 eyeWorld;
  uniform vec2 focus;
  uniform sampler2D impacts;

  float depthAt(vec2 uv){
    return clipPlanes.x/(1.-textureLod(depthMap,uv,0.).r*(1.-clipPlanes.x/clipPlanes.y));
  }
  vec2 projectPoint(vec3 p){
    return .5-.5*p.xy/(p.z*viewScale);
  }

  // The road writes inverse wet coverage to the opaque HDR alpha. Keep the
  // planar reflection for offscreen geometry, sky, transparent fire and misses.
  vec3 wetReflection(vec3 base,float mask,float z){
    if(mask<.085||z>17.)return base;
    vec3 p=vec3((2.*st-1.)*viewScale,-1.)*z;
    mat3 toWorld=mat3(eyeWorld);
    vec3 wp=toWorld*p+eyeWorld[3].xyz;
    if(abs(wp.y)>.046||abs(wp.x)>4.75)return base;
    vec2 q=wp.xz,axis=windFrame.xy;
    float crossWave=dot(q,vec2(-axis.y,axis.x));
    float t=windFrame.w;
    float phase=dot(q,axis)*31.+crossWave*4.3-t*5.1+.63*sin(crossWave*8.+t*.53);
    vec2 drops=textureLod(impacts,(q+vec2(4.48,28.8))/vec2(8.96,31.76),0.).rg;
    vec2 tilt=.009*axis*sin(phase)*(.43+.81*windFrame.z)+.017*drops;
    vec3 n=transpose(toWorld)*normalize(vec3(tilt.x,1.,tilt.y));
    vec3 ray=reflect(normalize(p),n);
    if(ray.z>-.055)return base;
    float lo=.055;
    // Quadratic spacing keeps the first intersections near the pavement.
    for(int j=1;j<=15;j++){
      float hi=.055+.059*float(j*j);
      vec3 pt=p+ray*hi;
      vec2 uv=projectPoint(pt);
      if(any(greaterThan(abs(uv-.5),vec2(.499))))break;
      if(-pt.z>depthAt(uv)){
        for(int i=0;i<4;i++){
          float mid=.5*(lo+hi);
          vec3 m=p+ray*mid;
          if(-m.z>depthAt(projectPoint(m)))hi=mid;
          else lo=mid;
        }
        pt=p+ray*hi;
        uv=projectPoint(pt);
        float gap=-pt.z-depthAt(uv);
        float thick=.051+.015*hi;
        float confidence=1.-smoothstep(thick*.28,thick,gap);
        confidence*=smoothstep(.012,.085,.5-max(abs(uv.x-.5),abs(uv.y-.5)));
        confidence*=smoothstep(.05,.16,hi)*(1.-smoothstep(9.,13.,hi));
        vec3 reflected=textureLod(source,uv,0.).rgb;
        float grazing=1.-clamp(dot(-normalize(p),n),0.,1.);
        float amount=mask*confidence*(.17+.36*grazing*grazing);
        return mix(base,min(reflected,vec3(3.,2.,1.5)),amount);
      }
      lo=hi;
    }
    return base;
  }

  // Smooth rack focus on the dolly. Bound the blur diameter and reject
  // foreground/background crossings to avoid halos around the eaves.
  vec3 rackFocus(vec3 sharp,float z){
    float coc=focus.x*min(3.45,9.2*abs(1./max(.4,z)-1./focus.y))*size.y/1080.;
    if(coc<.45)return sharp;
    vec3 acc=sharp;
    float w=1.;
    for(int i=0;i<8;i++){
      float a=float(i)*2.39996;
      vec2 uv=st+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/8.)*coc/size;
      float delta=abs(depthAt(uv)-z);
      float weight=1.-smoothstep(.06*z+.04,.23*z+.08,delta);
      acc+=textureLod(source,uv,0.).rgb*weight;
      w+=weight;
    }
    return mix(sharp,acc/w,.82*smoothstep(.45,1.35,coc));
  }
  vec3 lensLight(vec2 off,vec2 sunOffset,float r){
    vec2 ghost=off+1.56*sunOffset;
    float ghostR=dot(ghost,ghost);
    float line=exp(-abs(off.y)*215.-abs(off.x)*11.);
    return vec3(.014,.011,.007)*exp(-ghostR*960.)
      +vec3(.14,.068,.021)*line+vec3(.028,.012,.004)*exp(-r*10.);
  }
  vec3 duskGrade(vec3 rgb){
    float l=dot(rgb,vec3(.22,.68,.10));
    float shade=1.-smoothstep(.06,.43,l);
    float warm=smoothstep(.38,.88,l);
    vec3 c=mix(vec3(l),rgb,.91-.09*shade);
    c+=shade*vec3(.004,.018,.031);
    c+=warm*(1.-l)*vec3(.037,.009,-.033);
    // Preserve the black floor, with a gentle S curve through the midtones.
    return c+.135*c*(1.-c)*(2.*c-1.);
  }
`
