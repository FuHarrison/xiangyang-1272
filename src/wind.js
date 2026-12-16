import * as T from 'three'

// World XZ, from the houses towards the inn and slightly down the street.
// Integrate the gust analytically so transport never reverses or changes with FPS.
const direction=new T.Vector2(-.88,.475).normalize()
const bands=[[.218,.91,.24],[.116,1.768,1.51],[.068,3.23,3.14],[.052,.373,4.23]]
export const wind={
  vector:new T.Vector4(direction.x,direction.y,0,0),
  time:0, travel:0, gust:0, light:1, cloud:0,
  x:direction.x,z:direction.y,
  uniforms:{windFrame:{value:null},windClock:{value:0},cloudCover:{value:0}},
  update(t){
    let g=.52,travel=.52*t
    for(const [a,f,phase] of bands){
      g+=a*Math.sin(t*f+phase)
      travel+=a*(Math.cos(phase)-Math.cos(t*f+phase))/f
    }
    this.time=t
    this.gust=g
    this.travel=.49*t+.93*travel
    this.vector.set(this.x,this.z,g,this.travel)
    this.uniforms.windClock.value=t
    // Broad cloud density at the sun. Both the aureole and the directional
    // light sample this slow component, while fine wisps move independently.
    const u=this.travel*.029
    this.cloud=.5+.256*Math.sin(u*4.35+.67)+.156*Math.sin(u*7.3-1.31)+.085*Math.cos(u*11.55)
    this.uniforms.cloudCover.value=this.cloud
    this.light=1.047-.094*this.cloud
  }
}
wind.uniforms.windFrame.value=wind.vector
wind.update(0)

export const windGLSL=`
  uniform vec4 windFrame;
  uniform float windClock;
  uniform float cloudCover;
`

// A few tiny motes in the lit corridor, fading at both ends of their path.
// Coordinates are derived from IDs, leaving the model's seeded randomness intact.
export function dust(scene,sunlight){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(108*3),3))
  const shade={value:null}
  const mat=new T.ShaderMaterial({
    uniforms:{...wind.uniforms,shade,shadowSpace:{value:sunlight.shadow.matrix}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:windGLSL+`
      uniform mat4 shadowSpace;
      uniform highp sampler2DShadow shade;
      varying float radiance;
      float hash(float n){return fract(sin(n*43.529)*3067.66);}
      void main(){
        float id=float(gl_VertexID)+.38;
        float age=fract(hash(id)+windFrame.w*(.024+.021*hash(id+3.)));
        float z=-3.5-15.*hash(id+4.);
        float h=hash(id+5.);
        vec3 p=vec3(z*.17+.84,h*4.53+.55,z);
        p.xz+=windFrame.xy*(age-.5)*4.3;
        p.y+=.071*sin(windClock*1.52+id)+.24*age;
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((6.+7.*h)/max(.25,-v.z),1.,3.1);
        vec3 light=normalize(vec3(-.263,.335,-1.));
        float lit=smoothstep(.78,.992,dot(light,normalize(p-cameraPosition)));
        float visibility=texture(shade,(shadowSpace*vec4(p,1.)).xyz);
        radiance=(.14+1.62*visibility)*lit*pow(sin(age*3.14159265),2.)*(.26+.36*hash(id+7.));
      }`,
    fragmentShader:`varying float radiance;void main(){
      gl_FragColor=vec4(1.,.69,.32,radiance*(1.-smoothstep(.08,.5,length(gl_PointCoord-.5))));
    }`
  })
  const points=new T.Points(geo,mat)
  points.onBeforeRender=()=>{shade.value=sunlight.shadow.map.depthTexture}
  points.layers.set(1)
  points.frustumCulled=false
  points.renderOrder=5
  scene.add(points)
}
