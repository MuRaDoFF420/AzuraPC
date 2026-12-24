import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { keys, type Part } from "./parts";

type Point = [number,number,number];
const pi = Math.PI;
const black = 0x0a1019, rubber = 0x131922, slate = 0x303d50, alu = 0x677789;
const silver = 0xb2becb, nickel = 0x8192a9, blue = 0x357fff, frost = 0x94dfff, brass = 0xbd9056;

function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D)=>void) {
  const el = document.createElement("canvas");
  el.width=width;
  el.height=height;
  paint(el.getContext("2d")!);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Long softboxes reflected by machined edges, entirely local (no HDR download).
export function studio() {
  const map = texture(512,256,ctx=>{
    ctx.fillStyle="#101a2a";
    ctx.fillRect(0,0,512,256);
    for(const x of [12,260,354,459]){
      ctx.fillStyle=x===354?"#599eff":"#f1f7ff";
      ctx.fillRect(x,25,x===260?64:25,112);
      ctx.fillRect(x+28,22,3,94);
    }
    ctx.fillStyle="#b7cdea";
    ctx.fillRect(0,2,512,32);
    ctx.fillRect(0,147,512,6);
  });
  map.mapping=T.EquirectangularReflectionMapping;
  return map;
}

// Coordinates are in decimetres. The glass faces +Z, the intake faces +X.
// Bake detail into vertex-coloured batches per movable assembly, never across parts.
export function tower() {
  const rig = new T.Group();
  const pieces = {} as Record<Part,T.Group>;
  function group(name: string) {
    const node = new T.Group();
    node.name=name;
    rig.add(node);
    return node;
  }
  for(const key of keys) pieces[key]=group(key);
  const {case: frame, motherboard: board, ram, cpu, cooling, storage, gpu, psu} = pieces;
  const panel = group("panel"), intake=group("intake");
  const metal = new T.MeshStandardMaterial({vertexColors:true,metalness:.74,roughness:.34});
  const polymer = new T.MeshStandardMaterial({vertexColors:true,metalness:.26,roughness:.58});
  const led = new T.MeshBasicMaterial({vertexColors:true});
  const batches = new Map<T.Group,Map<T.Material,T.BufferGeometry[]>>();
  function add(node:T.Group, geo:T.BufferGeometry, color:number, pos:Point, rot:Point=[0,0,0], mat:T.Material=metal) {
    const g=geo.index ? geo.toNonIndexed() : geo;
    if(g!==geo) geo.dispose();
    const rgb=new T.Color(color);
    const colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) rgb.toArray(colors,i);
    g.deleteAttribute("uv");
    g.setAttribute("color",new T.BufferAttribute(colors,3));
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)));
    g.translate(...pos);
    if(!batches.has(node)) batches.set(node,new Map());
    const batch=batches.get(node)!;
    if(!batch.has(mat)) batch.set(mat,[]);
    batch.get(mat)!.push(g);
  }
  function box(node:T.Group,pos:Point,size:Point,color:number,r=0,mat:T.Material=metal,rot?:Point) {
    add(node,r ? new RoundedBoxGeometry(...size,1,r) : new T.BoxGeometry(...size),color,pos,rot,mat);
  }
  function disc(node:T.Group,pos:Point,r:number,h:number,color:number,mat=metal,segments=36) {
    add(node,new T.CylinderGeometry(r,r,h,segments),color,pos,[pi/2,0,0],mat);
  }
  function ring(node:T.Group,pos:Point,r:number,t:number,color:number,mat:T.Material=metal) {
    add(node,new T.TorusGeometry(r,t,6,64),color,pos,undefined,mat);
  }
  function wire(node:T.Group,points:Point[],r:number,color:number) {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(node,new T.TubeGeometry(curve,32,r,8,false),color,[0,0,0],undefined,polymer);
  }
  function decal(node:T.Group,pos:Point,w:number,h:number,map:T.Texture,rot:Point=[0,0,0]) {
    const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    face.position.set(...pos);
    face.rotation.set(...rot);
    node.add(face);
    return face;
  }
  const lettering = (text:string)=>texture(512,80,c=>{
    c.font="bold 62px Arial";
    c.textAlign="center";
    c.fillStyle="#c9e4ff";
    c.fillText(text,256,63,508);
  });
  const glow=texture(256,256,c=>{
    const grad=c.createRadialGradient(128,128,6,128,128,128);
    grad.addColorStop(0,"#2380ff06");
    grad.addColorStop(.53,"#398fff36");
    grad.addColorStop(.66,"#258bff99");
    grad.addColorStop(.72,"#267dfc41");
    grad.addColorStop(1,"#005bff00");
    c.fillStyle=grad; c.fillRect(0,0,256,256);
  });
  function halo(node:T.Group,pos:Point,d:number,rot?:Point) {
    const face=decal(node,pos,d,d,glow,rot);
    face.material.blending=T.AdditiveBlending;
  }
  const vent=texture(64,64,c=>{
    c.fillStyle="#090f1a";
    for(let j=0;j<4;j++) for(let i=-1;i<4;i++){
      c.beginPath(); c.arc(i*16+8+(j%2)*8,j*16+8,6,0,pi*2); c.fill();
    }
  });
  vent.wrapS=vent.wrapT=T.RepeatWrapping;
  vent.repeat.set(19,8);
  function fan(node:T.Group,x:number,y:number,z:number,r:number,lit=true) {
    disc(node,[x,y,z],r,.075,black,polymer,48);
    ring(node,[x,y,z+.05],.97*r,.032,alu);
    ring(node,[x,y,z+.06],.89*r,.024,lit ? frost : slate,lit ? led : metal);
    // Curved, pitched impeller blades taper at the hub.
    for(let i=0;i<11;i++){
      const a=i*pi*2/11;
      const blade = new T.Shape();
      blade.moveTo(.19*r,0);
      blade.quadraticCurveTo(.63*r,-.44*r,.83*r,-.18*r);
      blade.quadraticCurveTo(.91*r,-.06*r,.78*r,.17*r);
      blade.quadraticCurveTo(.58*r,.015*r,.19*r,.13*r);
      blade.closePath();
      const geo = new T.ExtrudeGeometry(blade,{depth:.016,bevelEnabled:false,curveSegments:5});
      geo.rotateX(.32);
      add(node,geo,lit?0x5d8ec5:slate,[x,y,z+.066],[0,0,a]);
    }
    disc(node,[x,y,z+.1],.278*r,.095,rubber);
    disc(node,[x,y,z+.154],.2*r,.014,alu);
    ring(node,[x,y,z+.16],.208*r,.007,lit ? frost : nickel,lit ? led : metal);
    if(lit) halo(node,[x,y,z+.17],r*2.68);
  }
  // Folded enclosure, recessed feet, vented roof, machined rails and front I/O.
  box(frame,[0,0,-1.01],[4.24,4.58,.12],slate,.04);
  for(const s of [-1,1]){
    box(frame,[0,2.24*s,0],[4.36,.16,2.24],slate,.045);
    box(frame,[0,2.28*s,1.12],[4.28,.025,.018],nickel);
    box(frame,[s*2.085,0,1.017],[.16,4.49,.18],slate,.022);
    box(frame,[s*2.083,0,-.91],[.18,4.48,.16],rubber);
    for(const t of [-1,1]) {
      box(frame,[s*1.68,-2.385,t*.82],[.62,.15,.32],black,.029,polymer);
      disc(frame,[s*2.082,t*2.072,1.133],.042,.018,nickel,metal,10);
      disc(frame,[s*2.082,t*2.072,1.144],.019,.01,black,polymer,6);
    }
  }
  box(frame,[-2.11,0,0],[.1,4.38,1.92],rubber);
  decal(frame,[-.17,2.323,0],3.59,1.83,vent,[-pi/2,0,0]);
  for(let i=0;i<6;i++) box(frame,[-2.17,-.48-i*.15,.22],[.16,.081,1.21],alu);
  for(const z of [-.54,-.24,.12,.4]) box(frame,[1.94,2.325,z],[.079,.022,.164],black,.01);
  box(frame,[1.94,2.339,.71],[.105,.02,.24],frost,.01,led);
  // Open front: three fans behind a comb of bevelled fins, no opaque front slab.
  for(const y of [-1.42,0,1.42]) {
    const rotor=new T.Group();
    fan(rotor,0,y,0,.68);
    for(const [mat,geos] of batches.get(rotor)!) {
      const dest=batches.get(intake) ?? new Map<T.Material,T.BufferGeometry[]>();
      batches.set(intake,dest);
      if(!dest.has(mat)) dest.set(mat,[]);
      for (const g of geos) dest.get(mat)!.push(g.rotateY(pi/2).translate(1.86,0,0));
    }
    batches.delete(rotor);
    rotor.rotation.y=pi/2; rotor.position.x=1.86;
    intake.add(rotor);
  }
  box(intake,[1.8,0,0],[.095,4.36,2.035],black);
  for(let i=0;i<21;i++){
    const z=-1+i*.1;
    box(intake,[2.18,0,z],[.046,4.33,.036],i===0||i===20?nickel:slate,.009);
    box(intake,[2.204,0,z+.014],[.006,4.3,.006],alu);
  }
  box(intake,[2.225,0,.97],[.022,4.24,.018],blue,0,led);
  box(intake,[2.237,-1.72,-.56],[.051,.249,.83],rubber,.014);
  decal(intake,[2.265,-1.72,-.56],.68,.14,lettering("AzuraPC"),[0,pi/2,0]);
  // Glass reflection and its dark edge are one movable, translucent leaf.
  const glass=decal(panel,[0,0,1.149],4.02,4.33,texture(512,512,c=>{
    const g=c.createLinearGradient(490,0,126,512);
    for(const [t,color] of [[0,"#ebf7ff65"],[.18,"#bee1ff27"],[.225,"#f2fbff38"],[.23,"#5484be12"],[.62,"#0c243b15"],[1,"#457cbb32"]] as const) g.addColorStop(t,color);
    c.fillStyle=g; c.fillRect(0,0,512,512);
    c.strokeStyle="#a6d4ff80"; c.lineWidth=3; c.strokeRect(0,0,512,512);
    c.fillStyle="#7cc3ff"; c.fillRect(507,8,4,492);
    c.fillStyle="#ecf8ff"; c.fillRect(507,12,4,46);
  }));
  glass.renderOrder=4;
  // PCB: traces, plated holes, slots, voltage regulation and heatsinks.
  box(board,[-.44,.445,-.83],[3.085,3.08,.068],0x172436,.024,polymer);
  for(let i=0;i<18;i++) {
    box(board,[-.51,.98-i*.1,-.79],[2.8,.011,.008],i%4 ? slate : alu);
    box(board,[-1.76+i*.15,.45,-.787],[.012,2.86,.008],slate);
  }
  for(const x of [-1.88,-.5,1]) for(const y of [1.88,.44,-.97]) disc(board,[x,y,-.765],.053,.037,brass,metal,10);
  box(board,[-1.704,1.13,-.566],[.48,1.5,.44],slate,.035);
  for(let i=0;i<12;i++) {
    box(board,[-1.735,1.76-i*.109,-.325],[.435,.038,.068],alu,0,metal,[0,0,.22]);
    box(board,[-1.35+i*.086,1.746,-.61],[.052,.28,.29],nickel);
    disc(board,[-1.31,1.51-i*.103,-.674],.044,.196,silver,metal,10);
  }
  for(const y of [-.38,-.68,-.91]) box(board,[-.64,y,-.69],[1.86,.084,.21],alu);
  for(let i=0;i<4;i++) box(board,[.22+i*.169,1.046,-.707],[.105,1.58,.175],rubber);
  box(board,[-.76,1.04,-.71],[.861,.86,.158],alu,.02);
  box(board,[-.76,1.04,-.61],[.748,.748,.066],rubber);
  box(cpu,[-.76,1.04,-.54],[.712,.712,.061],0x305668);
  box(cpu,[-.76,1.04,-.468],[.611,.61,.106],silver,.03);
  for(let i=0;i<16;i++) box(cpu,[-1.07+i*.041,.716,-.498],[.019,.04,.022],brass);
  decal(cpu,[-.76,1.04,-.411],.5,.127,lettering("CPU"));
  for(const x of [.39,.728]){
    box(ram,[x,1.04,-.418],[.094,1.52,.56],alu,.019);
    box(ram,[x,1.04,-.132],[.089,1.427,.052],blue,.014,led);
    box(ram,[x,1.04,-.1],[.043,1.393,.016],frost,0,led);
    for(let i=0;i<8;i++) box(ram,[x+.051,.45+i*.17,-.486],[.03,.12,.25],black);
  }
  box(storage,[-.684,.176,-.666],[1.46,.294,.173],rubber,.022);
  for(let i=0;i<8;i++) box(storage,[-1.34+i*.097,.176,-.565],[.041,.261,.034],nickel,0,metal,[0,0,-.32]);
  decal(storage,[-.296,.176,-.573],.48,.113,lettering("SSD"));
  // Liquid loop, cold plate, lit pump cap, roof heat exchanger.
  box(cooling,[-.4,1.996,.24],[3.15,.27,1.33],rubber,.032);
  for(let i=0;i<40;i++) box(cooling,[-1.91+i*.078,1.988,.911],[.034,.231,.03],alu);
  disc(cooling,[-.76,1.04,-.21],.466,.405,black);
  disc(cooling,[-.76,1.04,.032],.485,.12,alu);
  disc(cooling,[-.76,1.04,.102],.413,.038,black);
  ring(cooling,[-.76,1.04,.137],.398,.03,blue,led);
  ring(cooling,[-.76,1.04,.14],.355,.011,frost,led);
  halo(cooling,[-.76,1.04,.156],1.18);
  decal(cooling,[-.76,1.04,.164],.595,.14,lettering("AzuraPC"));
  for(const a of [0,.126]){
    wire(cooling,[[-.39,1.12+a,-.104],[-.17,1.06+a,.255],[.17,.82+a,.605],[.847,.884+a,.738],[1.15,1.39+a,.72],[.93-a,1.88,.55]],.055,rubber);
  }
  // Vertical graphics card, two inset fans, laminated fin stack and PCIe edge.
  box(gpu,[-.271,-.635,.35],[3.236,1.16,.36],black,.036);
  for(let i=0;i<53;i++) box(gpu,[-1.752+i*.058,-.631,.393],[.03,1.202,.389],alu);
  box(gpu,[-.271,-.64,.623],[3.27,1.215,.157],nickel,.072);
  box(gpu,[-.281,-.64,.7],[3.147,1.1,.058],rubber,.028);
  box(gpu,[-.66,-.07,.715],[2.39,.035,.04],frost,0,led);
  box(gpu,[-.64,-1.276,.35],[1.48,.097,.03],brass);
  for(const x of [-1.135,.563]) fan(gpu,x,-.636,.744,.55);
  for(let i=0;i<5;i++) box(gpu,[-.438+i*.075,-.66,.751],[.034,.872,.075],alu,0,metal,[0,0,-.27]);
  box(gpu,[-.27,-.66,.795],[.485,.16,.025],black,.009);
  decal(gpu,[-.27,-.66,.811],.45,.095,lettering("GPU"));
  // Bottom supply and individual sleeved leads.
  box(psu,[-.89,-1.773,.015],[2.187,.735,1.865],slate,.043);
  box(psu,[-.89,-1.776,.96],[2.093,.615,.058],rubber,.02);
  decal(psu,[-1.23,-1.787,.992],1.076,.232,lettering("AzuraPC"));
  for(let i=0;i<8;i++) {
    box(psu,[-.546+i*.071,-1.793,.995],[.029,.427,.013],alu,0,metal,[0,0,-.221]);
    const k=i*.045;
    wire(psu,[[.13,-1.83,.35+k],[.72,-1.87,.34+k],[1.418,-1.31,.275+k],[1.36,.42,-.04+k],[1.05,.67,-.53+k]],.022,i===3 ? blue : rubber);
  }
  for(const [node,byFinish] of batches) {
    for(const [mat,geos] of byFinish) {
      const geometry=mergeGeometries(geos);
      node.add(new T.Mesh(geometry,mat.clone()));
      geos.forEach(g=>g.dispose());
    }
  }
  metal.dispose(); polymer.dispose(); led.dispose();
  return {rig,pieces,glass,panel,intake};
}
