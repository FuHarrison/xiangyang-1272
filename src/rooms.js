import * as T from 'three'
import {mesh} from './geometry.js'
import {painted} from './materials.js'

// The outer lattice is still real wood. Three interior planes are intersected
// in window coordinates, so furniture slides against the far wall as we walk.
export function rooms(){
  const shelves=painted(768,512,c=>{
    c.fillStyle='#583728';c.fillRect(0,0,768,512)
    for(let i=0;i<29;i++){
      c.fillStyle=i%3?'#2c211c':'#6a4933'
      c.fillRect(i*27,0,2,512)
    }
    for(const x of [20,375,697]){
      c.fillStyle='#251910';c.fillRect(x,0,24,512)
      c.fillStyle='#836248';c.fillRect(x+23,0,3,512)
    }
    for(const y of [126,244,362]){
      for(let j=0;j<9;j++){
        const x=64+j*75,h=22+32*Math.sin(y+j*73)**2
        c.fillStyle=['#342517','#866349','#423028','#ac8658'][j%4]
        c.beginPath();c.moveTo(x-13,y)
        c.bezierCurveTo(x-35,y-h,x-5,y-h*.74,x-12,y-h)
        c.lineTo(x+12,y-h);c.bezierCurveTo(x+5,y-h*.74,x+35,y-h,x+13,y);c.fill()
        c.fillStyle='#29180e';c.fillRect(x-14,y-h-3,28,4)
      }
      c.fillStyle='#22150e';c.fillRect(0,y,768,17)
      c.fillStyle='#87614a';c.fillRect(0,y,768,3)
    }
  })
  const screen=painted(512,512,c=>{
    let seed=129
    const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
    c.fillStyle='#ceb48b';c.fillRect(0,0,512,512)
    for(let i=0;i<12500;i++){
      c.fillStyle=i%3===0?'#fff3cf47':'#441f0e29'
      c.fillRect(random()*512,random()*512,random()*4+1,.35+random())
    }
    c.globalCompositeOperation='destination-out'
    for(let i=0;i<14;i++){
      const x=random()*512,y=random()*512,scale=i<3?28:7
      c.beginPath()
      for(let j=0;j<39;j++){
        const a=j*.162,r=scale*(.64+.7*random())
        c.lineTo(x+r*Math.cos(a),y+r*Math.sin(a)*.55)
      }
      c.closePath();c.fillStyle='#000';c.fill()
    }
  })
  const material=new T.ShaderMaterial({
    uniforms:{paper:{value:screen},shelf:{value:shelves}},
    vertexShader:`
      varying vec2 windowUv;
      varying vec3 eye;
      varying float seed;
      void main(){
        windowUv=uv;
        vec3 world=(modelMatrix*vec4(position,1.)).xyz;
        vec3 n=normalize(mat3(modelMatrix)*normal);
        vec3 ray=world-cameraPosition;
        eye=vec3(dot(ray,vec3(n.z,0.,-n.x)),ray.y,-dot(ray,n));
        seed=color.r;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    vertexColors:true,
    fragmentShader:`
      uniform sampler2D paper,shelf;
      varying vec2 windowUv;
      varying vec3 eye;
      varying float seed;
      float inside(vec2 p,vec2 halfSize){
        vec2 d=abs(p)-halfSize;
        return 1.-smoothstep(-.003,.002,max(d.x,d.y));
      }
      void main(){
        vec2 ray=eye.xy/max(eye.z,.08);
        vec2 pane=windowUv-.5;
        vec2 back=pane+ray*.85,mid=pane+ray*.39;
        float lamp=step(.67,seed);
        float x=.43*sin(seed*31.);
        vec2 d=mid-vec2(x,-.074);
        float light=lamp*exp(-3.4*length(d));
        vec3 room=vec3(.013,.008,.004)+texture2D(shelf,back*.59+.5).rgb*
          inside(back,vec2(.84,.81))*(.44+2.02*light);
        float table=inside(mid-vec2(x,-.26),vec2(.45,.037))
          +inside(vec2(abs(mid.x-x)-.34,mid.y+.54),vec2(.033,.26));
        float stand=inside(d+vec2(0.,.107),vec2(.014,.095))+inside(d+vec2(0.,.048),vec2(.058,.013));
        room=mix(room,vec3(.009,.004,.002),clamp(table+stand,0.,1.));
        room+=vec3(1.,.372,.073)*lamp*(1.75*exp(-73.*length(d*vec2(1.8,.66)))+.119*exp(-9.*length(d)));
        vec2 curtain=pane+ray*.12;
        float fold=sin(curtain.x*86.+2.*sin(curtain.y*3.)+seed*16.);
        float hem=.315+.19*curtain.y+.08*sin(curtain.y*5.+seed*30.);
        room=mix(room,vec3(.071,.032,.015)*(.69+.26*fold)*(1.+light),
          smoothstep(hem,hem+.008,abs(curtain.x)));
        vec4 fibre=texture2D(paper,vec2(fract(windowUv.x+seed),windowUv.y));
        float rag=clamp(.27+.46*seed,0.,.76)*fibre.a;
        vec3 tint=fibre.rgb*(vec3(.07,.055,.044)+vec3(.54,.29,.102)*light);
        room=mix(room,tint,rag);
        room*=.57+.43*smoothstep(.0,.132,min(.5-abs(pane.x),.5-abs(pane.y)));
        gl_FragColor=vec4(room,1.);
      }`
  })
  material.userData.noShadow=true
  return (root,x,y,z,width,height)=>{
    const pane=new T.PlaneGeometry(width-.014,height-.014)
    const center=root.localToWorld(new T.Vector3(x,y,z))
    const tone=.5+.49*Math.sin(x*14.8+y*2.7+center.z*8.28+center.x*1.71)
    pane.setAttribute('color',new T.Float32BufferAttribute(Array(4).fill([tone,0,0]).flat(),3))
    mesh(root,pane,material,x,y,z+.005)
  }
}
