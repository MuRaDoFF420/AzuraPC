import * as T from "three";
import { studio, tower } from "./tower";
import { keys, type Part } from "./parts";

const ease=(x:number,a:number,b:number)=>T.MathUtils.smoothstep(x,a,b);
const centers:Record<Part,number[]>={
  cpu:[-.76,1.04,-.43],cooling:[-.76,1.04,.14],gpu:[-.26,-.64,.89],case:[2.08,1.9,1.13],
  ram:[.57,1.25,-.12],motherboard:[-1.74,1,-.32],storage:[-.69,.16,-.55],psu:[-.88,-1.77,.98],
};

export function createRenderer(canvas:HTMLCanvasElement,exporting=false) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power",preserveDrawingBuffer:exporting});
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(24,1,.1,100);
  const {rig,pieces,panel,glass,intake}=tower();
  scene.environment=studio();
  const sky=new T.HemisphereLight(0xb5d4ff,0x4b6fbe,.77);
  scene.add(rig,sky);
  function softbox(color:number, power:number,x:number,y:number,z:number){
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z);
    scene.add(light);
    return light;
  }
  const keyLight=softbox(0xe7f1ff,4.65,4,6,4);
  const rim=softbox(0x4184ff,4.35,-4,1,-3);
  softbox(0xa9ccff,1.46,-3,-1,3);
  const core=new T.PointLight(0x2279ff,3.1,3.8);
  core.position.set(.12,.35,1.06);
  pieces.motherboard.add(core);
  function setLightTheme(light:boolean) {
    scene.environmentIntensity=light ? 1.06 : .83;
    sky.intensity=light ? 1.22 : .77;
    keyLight.intensity=light ? 4.1 : 4.65;
    rim.intensity=light ? 3.6 : 4.35;
    core.intensity=light ? 3.65 : 3.1;
  }
  setLightTheme(false);
  const accent=new T.PointLight(0x7cc3ff,2.6,2.5);
  rig.add(accent);
  let aspect=1, selected:Part|null=null;
  const ray=new T.Raycaster();
  const hit=new T.Vector2();
  const vector=new T.Vector3();
  function resize(w:number,h:number,dpr:number){
    aspect=w/h;
    camera.aspect=aspect;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w,h,false);
  }
  function draw(progress:number,px=0,py=0,idle=0,compact=false) {
    // The same pose function is sampled in both directions. No accumulated deltas.
    const p=progress<.6?progress:(1-progress)*1.5;
    const pull=ease(p,.18,.57);
    const zoom=ease(p,0,.2)*(1-ease(p,.2,.44));
    const open=ease(p,.04,.26);
    const narrow=1-ease(aspect,1.2,1.58);
    panel.position.set(open*(-.7+narrow*1.25),0,open*(2.36-narrow*.92));
    glass.material.opacity=1-ease(p,.19,.34);
    panel.visible=glass.material.opacity>.01;
    const shell=ease(p,.24,.54);
    pieces.case.position.set(shell*3.03,-shell*.31,-shell*2.86);
    intake.position.set(shell*3.03+1.33*ease(p,.17,.48),-.31*shell,-shell*2.86);
    const move=(key:Part,start:number,end:number,x:number,y:number,z:number,angle=0)=>{
      const k=ease(p,start,end);
      const node=pieces[key];
      node.position.set(x*k,y*k,z*ease(p,start,start+(end-start)*.62));
      node.rotation.y=angle*k;
    };
    move("cooling",.18,.49,-2.75,1.05,1.32,.13);
    move("gpu",.2,.53,-2.52,-.65,1.64,.12);
    move("psu",.27,.56,.78,-.84,1.5);
    move("motherboard",.33,.58,.62,.06,-.38);
    move("ram",.28,.53,-.74,1.49,1.24,-.43);
    move("cpu",.3,.56,-1.02,.04,1.64,.21);
    move("storage",.31,.56,-.59,-.17,1.76,.11);
    rig.rotation.set(.268+py*.065-.012*pull,-.64+.213*pull+px*.128+idle*.024,0);
    rig.position.set(-.08-.84*pull,.276+idle*.038-.136*pull,0);
    const span=Math.max(6.72,7.64/aspect)*(1-zoom*.025);
    const expanded=Math.max(9.35,15.25/aspect);
    camera.position.z=T.MathUtils.lerp(span,expanded,pull)/(2*Math.tan(Math.PI/15));
    const shift=compact ? 0 : .12*(1-pull);
    camera.setViewOffset(aspect*1000,1000,-shift*aspect*1000,0,aspect*1000,1000);
    if(selected){
      const part=pieces[selected];
      accent.position.fromArray(centers[selected]).applyQuaternion(part.quaternion).add(part.position);
      accent.position.z+=.56;
    }else{
      accent.position.set(1.98,1.56,1.35).add(panel.position);
    }
    accent.intensity=selected?2.55:1.45*glass.material.opacity;
    renderer.render(scene,camera);
    return renderer.info.render;
  }
  function point(key:Part) {
    vector.fromArray(centers[key]).applyMatrix4(pieces[key].matrixWorld).project(camera);
    return [(vector.x+1)/2,(1-vector.y)/2];
  }
  function pick(x:number,y:number) {
    ray.setFromCamera(hit.set(x*2-1,1-y*2),camera);
    const first=ray.intersectObjects([...Object.values(pieces),intake],true)[0];
    if (!first) return null;
    let node=first.object;
    while(node.parent && node.parent!==rig) node=node.parent;
    return node===intake ? "case" : node.name as Part;
  }
  function highlight(next:Part|null) {
    if(next===selected) return;
    selected=next;
    for(const key of keys) {
      pieces[key].traverse(obj=>{
        if(obj instanceof T.Mesh && obj.material instanceof T.MeshStandardMaterial) {
          obj.material.emissive.setHex(key===next ? 0x103975 : 0);
        }
      });
    }
  }
  function dispose(){
    scene.traverse(node=>{
      if(node instanceof T.Mesh) {
        node.geometry.dispose();
        node.material.map?.dispose();
        node.material.dispose();
      }
    });
    scene.environment?.dispose();
    renderer.dispose();
  }
  return {draw,resize,dispose,pick,point,highlight,setLightTheme};
}
