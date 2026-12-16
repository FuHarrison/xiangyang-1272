import * as T from 'three'
import {noise} from './shaders.js'

// Top-down stain mask, shared by all five planks. Its coordinates are desk
// metres so a ring crosses a plank joint without restarting at its seam.
export function tableWear(painted){
  const marks=painted(1536,1024,(c,w,h)=>{
    c.fillStyle='#ffffff';c.fillRect(0,0,w,h)
    c.translate(w/2,h/2);c.scale(1024,1024)
    for(const [x,z,r] of [[.272,.203,.083],[-.257,-.134,.071],[.537,-.249,.062],
                            [.086,-.05,.157],[-.37,.137,.066],[.323,.176,.081]]){
      for(let i=0;i<17;i++){
        c.strokeStyle='rgba(63,22,5,.17)'
        c.lineWidth=.001+.005*(1+Math.sin(i*14.1))*.5
        c.beginPath();c.arc(x,z,r+.004*Math.sin(i*9),i*2.399,i*2.399+1.76);c.stroke()
      }
      for(let i=1;i<16;i++){
        const d=r*(.78+.74*Math.sin(25*i))
        c.fillStyle='#34130767'
        c.beginPath();c.arc(x+d*Math.cos(i),z+d*Math.sin(i),.001+.0005*(i%9),0,6.29);c.fill()
      }
    }
    for(let i=0;i<214;i++){
      const x=.7*Math.sin(i*171.),z=.46*Math.cos(i*24.67)
      const len=.033+.081*Math.sin(98*i)
      for(const j of [1,0]){
        c.beginPath();c.moveTo(x,z+.001*j)
        c.lineTo(x+len,z+.001*j+.021*Math.cos(i*14.17))
        c.lineWidth=.0006+.0005*(i%3)
        c.strokeStyle=j?'#ffdecaa1':'#301609a9';c.stroke()
      }
    }
  })
  return marks
}

// Fine glaze crazing in a reusable baked cell-distance texture. Mipmaps
// integrate the thin lines when a pot occupies only a few pixels.
export function patina(m,painted){
  const cracks=painted(512,512,c=>{
    const pixels=c.createImageData(512,512)
    const at=(i,j)=>.5+.41*Math.sin((i&15)*83.142+(j&15)*34.29)
    for(let v=0;v<512;v++)for(let u=0;u<512;u++){
      const x=u/32+.024*Math.sin(v*.19),y=v/32+.045*Math.cos(u*.31)
      let a=10,b=10
      for(let j=Math.floor(y)-1;j<=Math.floor(y)+1;j++){
        for(let i=Math.floor(x)-1;i<=Math.floor(x)+1;i++){
          const dx=x-i-at(i,j),dy=y-j-at(j+7,i)
          const d=dx*dx+dy*dy
          if(d<a){b=a;a=d}else b=Math.min(d,b)
        }
      }
      const k=4*(u+512*v)
      pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=255*T.MathUtils.smoothstep(b-a,.003,.054)
      pixels.data[k+3]=255
    }
    c.putImageData(pixels,0,0)
  },true)
  cracks.wrapS=cracks.wrapT=T.RepeatWrapping
  for(const key of ['jar','bowl','iron','edge']){
    const item=m[key],metal=key==='iron'||key==='edge'
    const old=item.onBeforeCompile
    item.customProgramCacheKey=()=>metal?'cast-iron':'tea-glaze'
    item.normalScale.setScalar(metal?.27:.055)
    item.roughness=metal?.86:.45
    item.onBeforeCompile=s=>{
      if(metal)old(s)
      s.uniforms.crazing={value:cracks}
      s.fragmentShader=noise+'\nuniform sampler2D crazing;\n'+s.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          vec2 coordWear=vNormalMapUv;
          float glaze=n2(coordWear*vec2(18.,32.));
          `+(metal?`
          float scaleWear=smoothstep(.5,.78,glaze*.59+.41*n2(coordWear*69.));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.133,.044,.014),scaleWear*.72);
          roughnessFactor=clamp(roughnessFactor+.3*scaleWear,.32,.91);`:`
          float vein=texture2D(crazing,coordWear*vec2(2.14,.96)).r;
          float wheel=sin(604.*coordWear.y+.47*sin(13.*coordWear.x));
          float mineral=n2(coordWear*vec2(97.,173.));
          float band=smoothstep(.89,.99,sin(25.*coordWear.y+.1*glaze));
          diffuseColor.rgb*=mix(.55,1.,vein)*(.86+.29*glaze+.035*wheel+.13*mineral);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.74,.57),band*.82);
          diffuseColor.rgb*=1.-.68*smoothstep(.88,.96,mineral);
          roughnessFactor=clamp(roughnessFactor-.044+.14*(1.-vein),.175,.49);`))
    }
  }
}

// Sample the street mirror along the reflected eye ray. The tea is shaded
// only in the main pass to avoid feedback into the same reflection target.
export function teaSurface(mirror){
  const tea=new T.MeshPhysicalMaterial({color:0x341405,roughness:.093,clearcoat:.93,clearcoatRoughness:.054})
  tea.userData.fine=true
  tea.onBeforeCompile=s=>{
    s.uniforms.reflection=mirror.reflection
    s.uniforms.reflectionMatrix=mirror.reflectionMatrix
    s.fragmentShader='uniform sampler2D reflection; uniform mat4 reflectionMatrix;\n'+s.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 eyeRay=transformDirectionByInverseViewMatrix(-normalize(vViewPosition),viewMatrix);
        vec3 intercept=cameraPosition+eyeRay*(cameraPosition.y+.0065)/max(.06,-eyeRay.y);
        vec4 anchor=reflectionMatrix*vec4(intercept,1.);
        vec2 coords=anchor.xy/anchor.w*.5+.5;
        float facing=clamp(-eyeRay.y,0.,1.);
        float sheen=(.14+.54*pow(1.-facing,3.))*smoothstep(.04,.18,facing);
        vec3 reflected=texture2D(reflection,clamp(coords,vec2(.01),vec2(.99))).rgb;
        outgoingLight=mix(outgoingLight,min(reflected,vec3(1.1)),sheen);
        #include <opaque_fragment>`)
  }
  return tea
}
