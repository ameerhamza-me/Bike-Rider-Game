import React,{useMemo,useRef,useLayoutEffect,useEffect} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {getBike} from "../shared/bikes.js";
const geos={box:new THREE.BoxGeometry(1,1,1),round:new RoundedBoxGeometry(1,1,1,2,.14),ball:new THREE.SphereGeometry(.5,18,12),cylinder:new THREE.CylinderGeometry(.5,.5,1,14),capsule:new THREE.CapsuleGeometry(.5,1,5,12),torus:new THREE.TorusGeometry(.36,.105,12,32)};
// Sculpted side panels taper into the tank, nose and belly instead of using slabs.
function sideFairingGeometry(){
 const shape=new THREE.Shape();
 shape.moveTo(-.56,.23);shape.lineTo(-.34,.40);shape.lineTo(.04,.33);shape.lineTo(.49,.13);
 shape.lineTo(.42,-.10);shape.lineTo(.12,-.34);shape.lineTo(-.29,-.36);shape.lineTo(-.49,-.18);shape.closePath();
 const geo=new THREE.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.055,bevelThickness:.045,curveSegments:6});
 geo.translate(0,0,-.065);geo.rotateY(-Math.PI/2);geo.computeVertexNormals();return geo;
}
geos.fairing=sideFairingGeometry();
// Profiled, lathed rubber and curved sheet-metal fenders.
geos.tyre=new THREE.LatheGeometry([[.33,-.065],[.39,-.09],[.44,-.075],[.465,-.04],[.47,0],[.465,.04],[.44,.075],[.39,.09],[.33,.065]].map(([x,y])=>new THREE.Vector2(x,y)),48);geos.tyre.rotateX(Math.PI/2);
function fenderGeometry(){const g=new THREE.TorusGeometry(.485,.022,8,40,Math.PI*.78);g.rotateZ(Math.PI*.11);g.rotateY(Math.PI/2);return g;}
geos.fender=fenderGeometry();
function Fender({p,width,c}){return <mesh position={p} geometry={geos.fender} scale={[width/.044,1,1]} material={material(c,.26,.48)} castShadow dispose={null}/>;}
function Coil({a,b}){const geo=useMemo(()=>{const points=[];for(let i=0;i<=96;i++){const t=i/96,ang=t*Math.PI*14;points.push(new THREE.Vector3(Math.cos(ang)*.064,t*.32,Math.sin(ang)*.064));}return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),96,.012,5,false);},[]);useEffect(()=>()=>geo.dispose(),[geo]);const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize());return <mesh position={a} quaternion={q} geometry={geo} material={material("#bfc3c4",.24,.72)} castShadow dispose={null}/>;}
const mats=new Map();
function material(color,rough=.58,metal=0){const key=color+rough+metal;if(!mats.has(key))mats.set(key,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}));return mats.get(key);}
function P({p,s,c,rot=[0,0,0],shape="round",rough=.58,metal=0,shadow=true}){
 return <mesh geometry={geos[shape]} material={material(c,rough,metal)} position={p} scale={s} rotation={rot} castShadow={shadow} receiveShadow dispose={null}/>;
}
function Bar({a,b,r=.045,c="#b7b9b7",metal=.55}){
 const p=useMemo(()=>new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5),[a.join(),b.join()]);
 const q=useMemo(()=>new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize()),[a.join(),b.join()]);
 return <mesh geometry={geos.cylinder} material={material(c,.35,metal)} position={p} quaternion={q} scale={[r*2,new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b)),r*2]} castShadow dispose={null}/>;
}
function Wheel({p,root,tyre=1,rim="wire",tread=false}){
 return <group position={p} ref={root}>
  <group rotation={[0,Math.PI/2,0]} scale={[1,1,tyre]}>
    <mesh geometry={geos.tyre} material={material("#151719",.94)} castShadow dispose={null}/>
    <mesh geometry={geos.torus} material={material("#a2a9a7",.29,.68)} scale={[.79,.79,.38]} dispose={null}/>
    {Array.from({length:rim==="wire"?32:5},(_,i)=>{const a=i*Math.PI*2/(rim==="wire"?32:5);return <P key={i} p={[Math.sin(a)*.14,Math.cos(a)*.14,0]} s={[rim==="wire"?.009:.075,.31,rim==="wire"?.026:.065]} rot={[0,0,-a]} c={rim==="wire"?"#c3c9c7":"#48535a"} metal={.65} shadow={false}/>;})}
    {tread&&Array.from({length:18},(_,i)=>{const a=i*Math.PI/9;return <P key={i} p={[Math.sin(a)*.45,Math.cos(a)*.45,0]} s={[.095,.045,.15]} rot={[0,0,-a]} c="#343939" shape="box" shadow={false}/>;})}
    <P p={[0,0,.025]} s={[.20,.11,.20]} c="#9da5a6" shape="cylinder" rot={[Math.PI/2,0,0]} metal={.6}/>
    <P p={[0,0,.09]} s={[.39,.022,.39]} c="#989b99" shape="cylinder" rot={[Math.PI/2,0,0]} metal={.7}/>
    <P p={[-.14,.06,.115]} s={[.12,.14,.09]} c="#433c36"/>
  </group>
 </group>;
}
function Human({rig,color}){
 return <group ref={rig.root}>
  <P p={[0,.04,.04]} s={[.44,.23,.29]} c="#293942"/>
  <group ref={rig.torso}>
   <P p={[0,.30,-.035]} s={[.51,.55,.34]} c="#263746" shape="round" rot={[-.13,0,0]}/>
   <P p={[0,.43,.13]} s={[.39,.065,.03]} c={color} shape="box"/>
   <P p={[0,.19,.14]} s={[.49,.08,.035]} c="#9dabaa" shape="box"/>
   <P p={[0,.61,-.065]} s={[.17,.14,.16]} c="#ad8065" shape="cylinder"/>
   <group ref={rig.head} position={[0,.82,-.08]}>
    <P p={[0,0,0]} s={[.49,.54,.51]} c="#deded4" shape="ball" rough={.32} metal={.12}/>
    <P p={[0,.015,-.196]} s={[.438,.25,.18]} c="#172e3a" shape="round" rough={.18} metal={.22}/>
    <P p={[0,-.19,-.096]} s={[.39,.145,.36]} c="#d7d7ce" shape="round"/>
    <P p={[0,.12,.23]} s={[.22,.055,.027]} c={color} shape="box"/>
   </group>
   {[-1,1].map((s,i)=><group key={s} ref={rig.arms[i]} position={[s*.25,.46,-.05]}>
    <P p={[0,-.173,0]} s={[.175,.35,.18]} c="#334858" shape="round"/>
    <P p={[0,-.08,.02]} s={[.18,.07,.16]} c={color}/>
    <group ref={rig.forearms[i]} position={[0,-.33,0]}>
     <P p={[0,-.15,0]} s={[.14,.31,.14]} c="#334858"/>
     <P p={[0,-.33,0]} s={[.16,.125,.14]} c="#292f30"/>
    </group>
   </group>)}
  </group>
  {[-1,1].map((s,i)=><group key={s} ref={rig.legs[i]} position={[s*.18,0,.05]}>
   <P p={[0,-.21,0]} s={[.205,.44,.22]} c="#293b48"/>
   <group ref={rig.shins[i]} position={[0,-.42,0]}>
    <P p={[0,-.20,0]} s={[.17,.42,.17]} c="#354a57"/>
    <P p={[0,-.425,-.08]} s={[.19,.15,.30]} c="#24282b" rough={.72}/>
    <P p={[0,-.49,-.08]} s={[.195,.04,.30]} c="#9b9990" shape="box"/>
   </group>
  </group>)}
 </group>;
}
// Combine the fixed pieces of each articulated segment into a few draw calls.
const batchedMaterials={
 matte:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.77}),
 gloss:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.18}),
 metal:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.33,metalness:.63})
};
function batchRigid(group,excluded=[]){
 if(!group)return ()=>{};
 group.updateWorldMatrix(true,true);
 const inv=group.matrixWorld.clone().invert(),parts={matte:[],gloss:[],metal:[]},originals=[],meshes=[];
 const walk=obj=>{
   if(excluded.includes(obj))return;
   if(obj.isMesh&&obj.material?.isMeshStandardMaterial){
     let g=obj.geometry.clone();
     if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}
     g.applyMatrix4(inv.clone().multiply(obj.matrixWorld));
     const color=obj.material.color,colors=new Float32Array(g.attributes.position.count*3);
     for(let n=0;n<colors.length;n+=3){colors[n]=color.r;colors[n+1]=color.g;colors[n+2]=color.b;}
     g.setAttribute("color",new THREE.BufferAttribute(colors,3));
     const kind=obj.material.metalness>.4?"metal":obj.material.roughness<.42?"gloss":"matte";
     parts[kind].push(g);originals.push(obj);return;
   }
   for(const child of obj.children)walk(child);
 };
 for(const child of group.children)walk(child);
 for(const [kind,geos] of Object.entries(parts)){
   if(!geos.length)continue;
   const geo=mergeGeometries(geos);geos.forEach(g=>g.dispose());if(!geo)continue;
   const mesh=new THREE.Mesh(geo,batchedMaterials[kind]);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);meshes.push(mesh);
 }
 if(meshes.length)originals.forEach(m=>m.visible=false);
 return ()=>{for(const m of meshes){group.remove(m);m.geometry.dispose();}originals.forEach(m=>m.visible=true);};
}
export default function RiderBike({id,color,name,bot,source,own,quality,playerId,bikeId,displayOnly=false}){
 const root=useRef(),bike=useRef(),front=useRef(),fw=useRef(),rw=useRef(),shadow=useRef();
 const rig={root:useRef(),torso:useRef(),head:useRef(),arms:[useRef(),useRef()],forearms:[useRef(),useRef()],legs:[useRef(),useRef()],shins:[useRef(),useRef()]},init=useRef(false);
 const accel=useRef(0),previous=useRef(0);
 const c=color||"#f3ac40",tag=useRef(),model=getBike(bikeId),body=model.body,paint=model.paint||c;
 const superSport=body==="superbike",sport=body==="sport"||superSport,trail=["trail","rally","scrambler"].includes(body),rally=body==="rally",scrambler=body==="scrambler",cruiser=body==="cruiser",commuter70=body==="commuter70",commuter125=body==="commuter125",utility=body==="utility",naked=body==="naked";
 const classic=commuter70||utility||cruiser||scrambler,slim=commuter70||utility,rim=classic||commuter125||trail?"wire":"cast";
 const tankY=cruiser?.99:trail?1.13:1.07,seatY=cruiser?1.12:trail?1.32:1.24;
 const parcelTexture=useMemo(()=>{
   const canvas=document.createElement("canvas");canvas.width=256;canvas.height=160;const ctx=canvas.getContext("2d");
   ctx.fillStyle="#172c2d";ctx.fillRect(0,0,256,160);ctx.fillStyle=c;ctx.fillRect(0,0,256,10);ctx.fillRect(0,150,256,10);
   ctx.fillStyle="#ffffff";ctx.font="900 46px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("DESI",128,52);
   ctx.fillStyle=c;ctx.font="900 39px system-ui";ctx.fillText("RIDER",128,101);
   const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return t;
 },[c]);useEffect(()=>()=>parcelTexture.dispose(),[parcelTexture]);
 const tagTexture=useMemo(()=>{
   if(own||!name)return null;
   const canvas=document.createElement("canvas");canvas.width=512;canvas.height=112;
   const ctx=canvas.getContext("2d");
   ctx.fillStyle="#15272af2";ctx.beginPath();ctx.roundRect(5,5,502,102,22);ctx.fill();
   ctx.strokeStyle=c;ctx.lineWidth=5;ctx.stroke();
   ctx.fillStyle="#ffffff";ctx.textAlign="center";ctx.textBaseline="middle";
   ctx.font="bold 38px system-ui, sans-serif";ctx.fillText(name,256,58,470);
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
 },[name,c,own,bot]);
 useEffect(()=>()=>tagTexture?.dispose(),[tagTexture]);
 useLayoutEffect(()=>{
   const groups=[
     [bike.current,[front.current,rw.current]],
     [front.current,[fw.current]],[fw.current,[]],[rw.current,[]],
     [rig.root.current,[rig.torso.current,...rig.legs.map(r=>r.current)]],
     [rig.torso.current,[rig.head.current,...rig.arms.map(r=>r.current)]],
     [rig.head.current,[]],
     ...rig.arms.map((a,i)=>[a.current,[rig.forearms[i].current]]),
     ...rig.forearms.map(a=>[a.current,[]]),
     ...rig.legs.map((a,i)=>[a.current,[rig.shins[i].current]]),
     ...rig.shins.map(a=>[a.current,[]])
   ];
   const cleanup=groups.map(([g,skip])=>batchRigid(g,skip));
   return ()=>cleanup.forEach(f=>f());
 },[c,bikeId,displayOnly]);
 useFrame((_,dt)=>{
   const g=source.current,r=g?.riders.find(p=>p.id===id);if(!root.current||!r){if(root.current)root.current.visible=false;return;}root.current.visible=true;
   if(displayOnly){root.current.position.set(0,0,0);root.current.rotation.y=0;return;}
   if(tag.current){
     const me=g.riders.find(p=>p.id===playerId);
     tag.current.visible=!!me&&Math.hypot(me.x-r.x,me.z-r.z)<46;
   }
   const a=init.current?1-Math.exp(-dt*25):1;init.current=true;
   if(Math.hypot(root.current.position.x-r.x,root.current.position.z-r.z)>15){root.current.position.set(r.x,0,r.z);root.current.rotation.y=r.yaw;}
   else{root.current.position.x=THREE.MathUtils.lerp(root.current.position.x,r.x,a);root.current.position.z=THREE.MathUtils.lerp(root.current.position.z,r.z,a);root.current.rotation.y+=Math.atan2(Math.sin(r.yaw-root.current.rotation.y),Math.cos(r.yaw-root.current.rotation.y))*a;}
   const t=r.crash?Math.max(0,g.elapsed-r.crash.start)*5.9/2.45:0,side=r.crash?.side||1;
   const smooth=(x)=>{x=THREE.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
   // The bike stays on its side while the separate rider stands, walks to it and lifts it.
   const fall=r.crash?smooth(t/.72)*(1-smooth((t-4.45)/.70)):0;
   const down=r.crash?smooth((t-.10)/.70)*(1-smooth((t-1.7)/.95)):0;
   const standPose=r.crash?smooth((t-1.70)/.95)*(1-smooth((t-5.2)/.65)):0;
   const walking=r.crash?smooth((t-2.65)/.18)*(1-smooth((t-4.24)/.21)):0;
   const approach=r.crash?smooth((t-2.65)/1.80):0;
   const mount=r.crash?smooth((t-5.15)/.70):0;
   const thrown=r.crash?smooth(t/.76):0;
   const air=r.crash&&t<.86?Math.sin(Math.PI*t/.86)*.68:0;
   const shake=r.crash?Math.sin(t*26)*Math.exp(-t*6)*.12:0;
   const separation=thrown*(1-mount);
   accel.current=THREE.MathUtils.lerp(accel.current,(r.speed-previous.current)/Math.max(dt,.015),Math.min(1,dt*8));previous.current=r.speed;
   bike.current.rotation.z=(r.lean||0)*(1-fall)+side*fall*1.36+shake;
   bike.current.position.y=fall*.55+Math.sin(g.elapsed*25)*Math.min(.025,Math.abs(r.speed)*.0014);
   bike.current.rotation.x=THREE.MathUtils.clamp(-accel.current*.002,-.05,.045)*(1-fall);
   front.current.rotation.y=(r.steerer||0)*.85+side*fall*.5;
   fw.current.rotation.x-=r.speed*dt/.465;rw.current.rotation.x-=r.speed*dt/.465;
   const human=rig.root.current;
   const behind=(.8+(r.crash?.slide||0)*.92)*(1-approach),sidePos=THREE.MathUtils.lerp(2.1,1.05,approach);
   human.position.set(side*separation*sidePos,THREE.MathUtils.lerp(seatY-.05,.34,down)+air-standPose*.18, separation*behind);
   const reach=r.crash?smooth((t-4.22)/.3)*(1-smooth((t-5.17)/.25)):0;
   human.rotation.set((-.12-(sport?.12:cruiser?-.04:0)-Math.min(.18,Math.abs(r.speed)*.007))*(1-down)+down*.35+reach*.30,side*separation*(.30+approach*.60),(r.lean||0)*(1-fall)-side*down*1.47-side*reach*.24);
   const stand=Math.max(down*.87,standPose,separation*.36);
   rig.torso.current.rotation.x=THREE.MathUtils.lerp(-.18,.08,stand)+reach*.47;
   rig.head.current.rotation.x=THREE.MathUtils.lerp(.12,-.12,down)-reach*.15;
   const stride=Math.sin(t*10.8)*walking;
   for(let i=0;i<2;i++){
     const s=i===0?-1:1,step=stride*s;
     rig.arms[i].current.rotation.set(THREE.MathUtils.lerp(.95,-.22+down*.82,stand)-step*.49+reach*.94,0,s*THREE.MathUtils.lerp(.12,.22+down*.55,stand));
     rig.forearms[i].current.rotation.x=THREE.MathUtils.lerp(.59,.17+down*.59,stand)+reach*.70;
     rig.legs[i].current.rotation.set(THREE.MathUtils.lerp(.94,.08+down*.15,stand)+step*.58,0,s*THREE.MathUtils.lerp(.09,.12+down*.13,stand));
     rig.shins[i].current.rotation.x=THREE.MathUtils.lerp(-1.52,-.08+down*.35,stand)-Math.max(0,-step)*.65;
   }
 });
 return <group ref={root}>
  {tagTexture&&<sprite ref={tag} position={[0,3.05,0]} scale={[Math.max(2,Math.min(4.6,name.length*.22+1.1)),.7,1]}><spriteMaterial map={tagTexture} transparent depthWrite={false}/></sprite>}
  <mesh ref={shadow} rotation={[-Math.PI/2,0,0]} position={[0,.045,.08]} scale={[.71,1.55,1]}><circleGeometry args={[1,32]}/><meshBasicMaterial color="#152522" transparent opacity={.28} depthWrite={false}/></mesh>
  <group ref={bike}>
   <Wheel p={[0,.47,1.0]} root={rw} tyre={model.tyre} rim={rim} tread={trail}/>
   <group ref={front} position={[0,.47,-1.03]}>
    <Wheel p={[0,0,0]} root={fw} tyre={model.tyre*.95} rim={rim} tread={trail}/>
    {[-1,1].map(s=><group key={s}>
      <Bar a={[s*.17,.06,0]} b={[s*.17,.93,.31]} r={.058}/>
      <Bar a={[s*.17,.04,0]} b={[s*.17,.39,.13]} r={.075} c="#2d3738" metal={.22}/>
      <Bar a={[s*.15,.92,.32]} b={[s*.45,1.04,.27]} r={.035}/>
      <P p={[s*.43,1.04,.27]} s={[.22,.09,.083]} c="#202728" rough={.9}/>
      <Bar a={[s*.4,1.04,.29]} b={[s*.5,1.25,.32]} r={.025} c="#394445"/>
      <P p={[s*.51,1.28,.31]} s={[.23,.13,.075]} c="#344244"/>
    </group>)}
    <Fender p={[0,trail?.13:0,0]} width={slim?.19:.27} c={slim?"#d0d7d3":paint}/>
    <P p={[0,.84,.01]} s={[sport?.70:naked?.57:commuter125?.43:.39,.32,.26]} c={classic?model.trim:"#30383c"} shape={classic?"ball":"round"}/>
    {sport||naked?[-1,1].map(side=><P key={side} p={[side*.16,.84,-.19]} s={[superSport?.29:.26,.13,.06]} rot={[0,side*.16,side*.18]} c="#fff1d5" rough={.16}/>):<P p={[0,.84,-.14]} s={[commuter125?.41:.32,commuter125?.19:.24,.06]} c="#fff0cf" shape={classic?"ball":"round"} rough={.2}/>}
    {(sport||rally)&&<><P p={[0,1.12,-.02]} s={[superSport?.59:.47,rally?.68:.34,.09]} rot={[-.30,0,0]} c="#365262" rough={.15} metal={.48}/><P p={[0,1.02,-.10]} s={[rally?.60:.65,.17,.17]} c={paint} shape="ball" rot={[-.21,0,0]}/></>}
    {naked&&<P p={[0,1.04,-.08]} s={[.55,.10,.21]} c={model.trim}/>}
    {slim&&[-1,1].map(side=><P key={side} p={[side*.28,.83,.01]} s={[.12,.10,.14]} c="#e3a241" rough={.27}/>)}
    <P p={[0,1.04,.32]} s={[.32,.075,.22]} c="#303839"/>
   </group>
   <Fender p={[0,.47,1]} width={slim?.20:.30} c={slim?"#c4c8c8":paint}/>
   {/* triangular chassis, finned engine, chain cover, shock absorbers, tank */}
   {[-1,1].map(s=><group key={s}>
    <Bar a={[s*.15,.63,.7]} b={[s*.16,1.19,-.34]} r={.055} c={naked?"#bba06a":"#354044"} metal={.28}/>
    <Bar a={[s*.18,.63,.65]} b={[s*.17,.58,-.56]} r={.055} c={naked?"#bba06a":"#354044"} metal={.28}/>
    <Bar a={[s*.17,.58,-.56]} b={[s*.15,1.17,-.44]} r={.055} c={naked?"#bba06a":"#354044"} metal={.28}/>
    <Bar a={[s*.22,.46,.95]} b={[s*.23,.94,.49]} r={.055}/>
    <Bar a={[s*.23,.62,.79]} b={[s*.23,.89,.55]} r={.079} c="#3f4849"/>
    <Coil a={[s*.23,.59,.82]} b={[s*.23,.94,.49]}/>
    <P p={[s*.34,.64,.06]} s={[.26,.07,.10]} c="#393e3d"/>
   </group>)}
   <P p={[0,.73,.04]} s={[slim?.36:superSport?.66:.52,slim?.35:.49,slim?.55:.61]} c={sport||naked?"#323a3f":"#596267"} rough={.43} metal={.65}/>
   {Array.from({length:8},(_,n)=>n).map(n=><P key={n} p={[0,.59+n*.046,-.22]} s={[slim?.39:.57,.023,.35]} c="#93999a" metal={.7}/>)}
   <P p={[0,tankY,-.30]} s={[.67*model.tank,slim?.33:cruiser?.50:.55,cruiser?1.12:slim?.85:.90]} c={paint} shape={classic||commuter125||sport?"ball":"round"} rough={.24} metal={.3}/>
   <P p={[0,tankY+(slim?.18:.26),-.26]} s={[.15,.035,.15]} c="#adb3b0" shape="cylinder" metal={.75}/>
   <P p={[0,seatY-.15,.58]} s={[.49*model.tank,.23,superSport?.66:.88]} c={paint} rough={.28} metal={.28}/>
   <P p={[0,seatY,.28]} s={[slim?.43:cruiser?.60:.54,slim?.13:.17,slim?1.24:cruiser?1.07:.94]} c={scrambler?"#514037":"#282d2e"} rough={.85}/>
   {scrambler&&Array.from({length:7},(_,i)=><P key={i} p={[0,seatY+.09,-.12+i*.12]} s={[.50,.023,.045]} c="#76614a"/>)}
   {sport&&<><P p={[0,1.32,.83]} s={[.47,.20,.64]} c={paint} shape="ball" rot={[-.22,0,0]}/><P p={[0,1.44,.74]} s={[.45,.09,.40]} c="#262f37"/></>}
   <Bar a={[.29,.70,-.40]} b={[.31,.48,-.22]} r={.036} c="#aeb4b6"/><Bar a={[.31,.48,-.22]} b={[.32,trail?.77:.48,.22]} r={.038} c="#aeb4b6"/><P p={[.32,trail?.77:.48,.67]} s={[slim?.105:.16,.93,slim?.105:.16]} rot={[Math.PI/2,0,0]} shape="cylinder" c={model.trim} metal={.78} rough={.27}/><P p={[.32,trail?.77:.48,1.14]} s={[.075,.025,.075]} rot={[Math.PI/2,0,0]} shape="cylinder" c="#17191a"/>
   {(cruiser||scrambler||superSport)&&<P p={[-.32,scrambler?.79:.48,.57]} s={[.16,.16,.95]} c={model.trim} metal={.78} rough={.27}/>}
   {[-1,1].map(side=><group key={"model"+side}>
    {(commuter70||commuter125||utility)&&<>
     <P p={[side*(.31*model.tank),tankY,-.28]} s={[.028,slim?.075:.10,.50]} c={model.trim} rot={[0,0,side*.04]} rough={.27}/>
     <P p={[side*.27,.91,.30]} s={[.10,commuter125?.35:.20,.52]} c={paint} rot={[0,0,-side*.13]}/>
     <P p={[side*.33,.91,.30]} s={[.018,.045,.33]} c={c} shape="box"/>
    </>}
    {sport&&<><P p={[side*.33,.85,-.45]} s={[superSport?1.28:.9,superSport?1:.78,superSport?1.05:.88]} c={paint} shape="fairing" rot={[.12,0,side*.13]} rough={.23} metal={.15}/><P p={[side*.445,.86,-.44]} s={[.025,.07,.50]} c={model.trim} rot={[.12,0,0]}/><P p={[side*.445,.73,-.22]} s={[.035,.09,.26]} c="#26313a" rot={[.15,0,0]}/></>}
    {superSport&&<><P p={[side*.55,.93,-.83]} s={[.28,.065,.25]} rot={[0,side*.18,side*.12]} c="#2d333a"/><P p={[side*.42,1.02,-.66]} s={[.04,.07,.46]} c={c}/></>}
    {trail&&<><Bar a={[side*.31,.55,-.43]} b={[side*.46,.86,-.05]} r={.045} c={model.trim}/><Bar a={[side*.46,.86,-.05]} b={[side*.33,1.05,.31]} r={.042} c={model.trim}/></>}
    {rally&&<><P p={[side*.36,1.0,-.46]} s={[.20,.52,.63]} c={paint} rot={[.15,0,side*.18]}/><P p={[side*.48,.88,-.42]} s={[.03,.30,.30]} c={model.trim}/></>}
    {(body==="standard"||naked)&&<><P p={[side*.31,.83,-.23]} s={[.18,naked?.47:.36,.53*model.tank]} c={model.trim} shape="round" rough={.46}/>{naked&&<P p={[side*.43,.77,-.29]} s={[.055,.29,.38]} c="#222c31"/>}</>}
    {cruiser&&<><P p={[side*.31,.73,.18]} s={[.14,.25,.37]} c="#c3c6c4" metal={.75}/><P p={[side*.35,.87,.49]} s={[.16,.24,.46]} c={paint}/></>}
   </group>)}
   {utility&&<P p={[0,1.22,.94]} s={[.47,.06,.54]} c="#aab2af" metal={.65}/>}
   {rally&&<P p={[0,.50,-.12]} s={[.58,.11,.69]} c="#abb4b9" metal={.55}/>}
   <P p={[.32,.48,1.135]} s={[.13,.13,.035]} c="#3e4343"/>
   <P p={[0,1.07,1.29]} s={[.36,.15,.12]} c="#b63830"/>
   <P p={[0,.90,1.32]} s={[.33,.13,.032]} c="#e1e2d4"/>
   {!displayOnly&&<>
   <P p={[0,1.36,1.03]} s={[.76,.11,.78]} c="#465052"/>
   <P p={[0,1.68,1.00]} s={[.77,.64,.70]} c={c} rough={.84}/>
   {[-1,1].map(s=><group key={s}><P p={[s*.325,1.68,1.33]} s={[.075,.62,.035]} c="#26383a" rough={.93}/><P p={[s*.39,1.67,.99]} s={[.035,.42,.48]} c="#263a3a" rough={.86}/><P p={[s*.407,1.85,.99]} s={[.02,.06,.43]} c="#f1d99d"/></group>)}
   <mesh position={[0,1.72,1.358]}><planeGeometry args={[.54,.37]}/><meshBasicMaterial map={parcelTexture} toneMapped={false}/></mesh>
   <P p={[0,2.025,1.00]} s={[.82,.08,.77]} c="#e7d3a4"/>
   
   <P p={[0,1.435,1.36]} s={[.55,.035,.018]} c="#f0e2b7" shape="box"/>
   </>}
  </group>
  {!displayOnly&&<Human rig={rig} color={c}/>}
 </group>;
}
