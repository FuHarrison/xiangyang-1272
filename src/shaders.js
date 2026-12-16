import {wind,windGLSL} from './wind.js'
export const noise = /* glsl */`
float hash21(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float n2(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
            mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
}
float fractal(vec2 p){
 return .54*n2(p)+.27*n2(p*2.13+8.)+.13*n2(p*4.35)+.06*n2(p*9.11);
}`
const world = `
 vec4 wp=vec4(transformed,1.);
 #ifdef USE_INSTANCING
  wp=instanceMatrix*wp;
 #endif
 vPlace=(modelMatrix*wp).xyz;
`
const color={
 wall:`
 vec2 w=vPlace.xy+vec2(.34*vPlace.z,0.);
 float damp=fractal(w*vec2(1.7,.38));
 float oxide=fractal(w*.58+7.);
 float moss=smoothstep(.57,.77,damp*.55+oxide*.28+n2(w*18.)*.17+.14*exp(-max(0.,w.y)*.67));
 float streak=fractal(w*vec2(2.65,.43)+32.);
 moss=max(moss,smoothstep(.545,.79,streak*.62+.23*oxide+.15*n2(w*36.))*smoothstep(1.,6.,w.y));
 diffuseColor.rgb*=.55+.8*oxide+.17*n2(w*21.);
 diffuseColor.rgb*=.78+.32*streak;
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.38,.68,.18),moss);
 float dampBase=1.-smoothstep(.06,.84,w.y+.26*oxide-.13*streak);
 float spores=smoothstep(.34,.71,damp*.53+.47*n2(w*39.));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.43,.33)+spores*vec3(.21,.28,.045),dampBase);
 diffuseColor.rgb*=.88+.24*smoothstep(.26,.69,texture2D(map,vMapUv).r*1.84);`,
 timber:`
 diffuseColor.rgb*=vec3(.79,.98,1.11)*(.68+.58*n2(vec2(vPlace.x*1.7+vPlace.z*2.,vPlace.y*.85)));
 float lower=1.-smoothstep(.11,.91,vPlace.y-.24*n2(vPlace.xz*5.4));
 vec2 fibres=vMapUv*vec2(177.,4.8);
 float split=smoothstep(.78,.965,n2(fibres+vec2(.035*sin(fibres.y*9.),0.)));
 float dampWood=lower*(.33+.44*n2(vMapUv*vec2(35.,4.)));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.27,.35,.25),dampWood);
 diffuseColor.rgb*=1.-split*.62*(1.-smoothstep(1.,2.5,fwidth(fibres.x)));`,
 plaster:`
 float dirt=fractal(vPlace.zy*vec2(.69,.34));
 diffuseColor.rgb*=.51+.49*dirt;
 vec2 lime=vec2(vPlace.z+vPlace.x,vPlace.y);
 float stain=n2(lime*vec2(13.,.79))*.63+.37*n2(lime*vec2(47.,3.2));
 float capillary=1.-smoothstep(.34,.97,vPlace.y+.35*dirt-.25*stain);
 float splatter=smoothstep(.57,.71,n2(lime*103.)*.71+.29*stain);
 float run=smoothstep(.57,.79,stain)*smoothstep(1.25,3.36,lime.y);
 diffuseColor.rgb*=1.-run*.38;
 diffuseColor.rgb*=mix(vec3(1.),vec3(.63,.51,.35)*(1.-.64*splatter),capillary);
 diffuseColor.rgb*=.76+.24*smoothstep(.21,.67,lime.y);
 `,
 tile:`
 vec2 pitch=vec2(vPlace.z+vPlace.x,vPlace.y);
 float variation=n2(pitch*vec2(4.,2.));
 float wetEdge=smoothstep(.58,.82,.66*variation+.34*n2(pitch*44.));
 diffuseColor.rgb*=vec3(.86,.92,.99)*(.79+.45*variation);
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.52,.59,.27),wetEdge*.79);`,
 road:`
 vec2 q=vPlace.xz;
 float macro=fractal(q*vec2(.92,.58)+9.);
 float altMix=vTerrain.x;
 vec2 altUV=vMapUv*vec2(1.13,.92)+vec2(.51,.36);
 float height=mix(texture2D(stoneHeight,vMapUv).r,texture2D(stoneHeight,altUV).r,altMix);
 float elevation=vTerrain.z+.041*(height-.615);
 float puddle=1.-smoothstep(-.0103,-.0023,elevation+.0051*(macro-.5));
 // The live impact field is in metres in world XZ, independent of UV tiling.
 vec4 hit=texture2D(impacts,(q+vec2(4.48,28.8))/vec2(8.96,31.76));
 float pool=smoothstep(.13,.63,hit.a+min(hit.a*2.,1.)*(.37*(macro-.5)+.19*(n2(q*16.)-.5)-elevation*9.));
 vec2 dirtUv=vMapUv*vec2(1.75,1.74)+.061*macro;
 vec3 dirt=texture2D(earthMap,dirtUv).rgb;
 float grime=smoothstep(.025,.952,vTerrain.y+.33*(macro-.5)+.25*(n2(q*14.)-.5)+.21*(dirt.r-.15));
 diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,altUV).rgb,altMix);
 diffuseColor.rgb*=vec3(.74,.811,.844)*(.46+macro*.76)*(1.-puddle*.43);
 diffuseColor.rgb=mix(diffuseColor.rgb,dirt*(.44+.39*macro),grime);
 float drain=1.-smoothstep(.05,.28,abs(abs(q.x)-3.25+.093*sin(q.y*3.)));
 float fines=smoothstep(.6,.86,n2(q*84.))*(1.-smoothstep(.34,.55,height));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.065,.037),fines*.46);
 diffuseColor.rgb*=1.-.4*pool-.19*drain*grime;
 puddle=max(puddle,pool);`
}
const wetness = `
 roughnessFactor=mix(roughnessFactor,texture2D(roughnessMap,altUV).g,altMix);
 // Phase advances with integrated wind speed. Damp, unpooled stone
 // retains its original normal. Short waves fade before their Nyquist limit.
 vec2 axis=windFrame.xy,side=vec2(-axis.y,axis.x);
 float gust=windFrame.z,travel=windFrame.w;
 float along=dot(q,axis),acrossWave=dot(q,side);
 float mainPhase=along*31.+acrossWave*4.3-travel*5.1+.63*sin(acrossWave*8.+travel*.53);
 float tinyPhase=along*77.-acrossWave*17.-travel*9.4+.52*sin(mainPhase*.64);
 float crossPhase=along*48.+acrossWave*32.-travel*6.1;
 vec3 phase=vec3(mainPhase,crossPhase,tinyPhase);
 vec3 waves=sin(phase)*(1.-smoothstep(vec3(1.15),vec3(3.1),fwidth(phase)));
 vec2 surfaceWave=axis*dot(waves,vec3(.73,.36,.26))+side*dot(waves,vec3(.084,.34,-.21));
 float coverage=max(puddle*(1.-grime),pool);
 surfaceWave=surfaceWave*coverage*(.43+.81*gust)+hit.rg*coverage*1.65;
 vec3 waveTilt=mat3(viewMatrix)*vec3(surfaceWave.x,0.,surfaceWave.y);
 float wet=max(puddle,.78*(1.-smoothstep(.17,.52,roughnessFactor)))*(1.-grime);
 wet=max(wet,pool);
 roughnessFactor=mix(max(.395,roughnessFactor),.05,wet);
 roughnessFactor=mix(roughnessFactor,.86,grime*(1.-pool));`
const reflection = `
 vec4 projected=reflectionMatrix*vec4(vPlace.x,-.0065,vPlace.z,1.);
 vec2 coord=projected.xy/projected.w*.5+.5;
 vec2 ripple=vec2(n2(q*vec2(9.,37.)),n2(q*vec2(7.,23.)+7.))-.5;
 vec3 mirrorColor=texture2D(reflection,clamp(coord+ripple*mix(.021,.003,wet)+waveTilt.xy*vec2(.004,.009)+vec2(0.,waveTilt.z*.005),.002,.998)).rgb;
 float facing=1.-clamp(dot(normal,geometryViewDir),0.,1.);
 float fres=.058+.69*pow(facing,2.45);
 outgoingLight=mix(outgoingLight,mirrorColor,clamp((.025+.975*wet)*(fres+.116)*(1.-.65*grime*(1.-pool)),0.,.88));
 // Elongated microfacet glints broken up by water coverage and stone edges.
 vec3 sight=normalize(vPlace-cameraPosition);
 float across=abs(sight.x-.263*sight.z+ripple.x*.055+surfaceWave.x*.024);
 float lobe=exp(-across*across*265.)*smoothstep(-.79,-.49,sight.y)*(1.-smoothstep(-.21,-.08,sight.y));
 float sparkle=.12+.88*smoothstep(.33,.77,n2(q*vec2(12.,71.)));
 sparkle*=clamp(1.+.57*surfaceWave.x+.38*surfaceWave.y,.42,1.67);
 float corridor=1.-smoothstep(1.1,3.4,abs(cameraPosition.x));
 outgoingLight+=vec3(1.,.378,.092)*lobe*sparkle*(.053+wet*2.12)*corridor;
 vec3 fireDir=normalize(vec3(2.49,0.,-3.86)-cameraPosition);
 float fireTrack=length((sight.xz-fireDir.xz)*vec2(1.,.34));
 float orange=exp(-fireTrack*fireTrack*58.)*(1.-smoothstep(1.25,3.2,distance(q,vec2(2.49,-3.86))));
 outgoingLight+=vec3(1.,.146,.018)*orange*sparkle*(.065+wet*.79);
 float glint=.62+.38*dot(hit.rg,vec2(.31,.95));
 outgoingLight+=vec3(.91,.717,.438)*hit.b*coverage*glint*(.194+.27*min(1.,mirrorColor.r));
 vec2 floorUv=(q+vec2(6.,29.))/vec2(12.,36.);
 float occlusion=texture2D(groundOcclusion,floorUv).r;
 outgoingLight*=1.-.69*occlusion;`
export function age(m,kind,mirror) {
  if(!color[kind])return m
  m.customProgramCacheKey=()=>m.userData.marks?'tabletop':kind
  m.onBeforeCompile=s=>{
    const after=(key,code)=> '#include <'+key+'>\n'+code+'\n'
    s.vertexShader='varying vec3 vPlace;\n'+s.vertexShader.replace('#include <project_vertex>',after('project_vertex',world))
    if(kind==='timber'){
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',after('normal_fragment_maps',`
        vec3 face=abs(transformDirectionByInverseViewMatrix(nonPerturbedNormal, viewMatrix));
        float rubbed=1.-smoothstep(.035,.27,max(face.x,max(face.y,face.z))-.68);
        float wear=n2(vPlace.xy*14.+vPlace.zy*22.);
        diffuseColor.rgb+=vec3(.063,.037,.018)*rubbed*smoothstep(.37,.71,wear);`))
    }
    if(['timber','plaster','wall'].includes(kind)){
      // Broad first bounce from the bright plaster and the cooler paving.
      // Evaluate in world space so the mirror sees the same diffuse return.
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 wallN=transformDirectionByInverseViewMatrix(normal,viewMatrix);
        float falloff=1.-smoothstep(.65,6.7,vPlace.y);
        float bounceSide=.5+.5*wallN.x;
        vec3 returnLight=mix(vec3(.075,.092,.132),vec3(.239,.144,.063),bounceSide);
        float lowerHemisphere=clamp(.68-.55*wallN.y,0.,1.);
        outgoingLight+=diffuseColor.rgb*returnLight*lowerHemisphere*falloff;
        #include <opaque_fragment>`)
    }
    if(m.userData.marks){
      s.uniforms.marks={value:m.userData.marks}
      s.fragmentShader='uniform sampler2D marks;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 top=mat2(.99281,-.11971,.11971,.99281)*(vPlace.xz+vec2(2.435,3.14));
        vec3 mark=texture2D(marks,.5+top*vec2(.66667,-1.)).rgb;
        diffuseColor.rgb*=mix(vec3(1.),mark,.87*smoothstep(.745,.761,vPlace.y));`)
    }
    if(kind==='road'){
      Object.assign(s.uniforms,wind.uniforms,mirror,{stoneHeight:{value:m.displacementMap}})
      s.vertexShader='attribute vec3 terrain; varying vec3 vTerrain;\n'+s.vertexShader.replace('#include <begin_vertex>',after('begin_vertex','vTerrain=terrain;'))
      s.fragmentShader='varying vec3 vTerrain; uniform sampler2D stoneHeight,earthMap,earthNormal;\n'+s.fragmentShader
        .replace('#include <lights_physical_fragment>',after('lights_physical_fragment',`
          material.clearcoat=mix(.015,.63,wet);
          material.clearcoatRoughness=mix(.66,.052,wet);`))
      s.fragmentShader=windGLSL+'uniform mat4 reflectionMatrix;uniform sampler2D reflection,groundOcclusion,impacts;\n'+s.fragmentShader
        .replace('#include <roughnessmap_fragment>',after('roughnessmap_fragment',wetness))
        .replace('#include <normal_fragment_maps>',after('normal_fragment_maps',`
          vec3 altN=texture2D(normalMap,altUV).xyz*2.-1.;
          altN.xy*=normalScale;
          normal=normalize(mix(normal,normalize(tbn*altN),altMix));
          vec3 earthN=texture2D(earthNormal,dirtUv).xyz*2.-1.;
          normal=normalize(mix(normal,normalize(tbn*earthN),grime));
          normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),wet*.92)+.018*waveTilt);`))
        .replace('#include <opaque_fragment>',reflection+`
          #include <opaque_fragment>
          // The HDR target is opaque. Alpha carries coverage only until compositing.
          gl_FragColor.a=1.-clamp(coverage*(1.-.75*occlusion),0.,1.);`)
    }
    s.fragmentShader='varying vec3 vPlace;\n'+noise+'\n'+s.fragmentShader.replace('#include <map_fragment>',after('map_fragment',color[kind]))
  }
  return m
}
