import React,{useMemo,useRef,useEffect} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {TRAFFIC_DIM} from "../shared/simulation.js";
const TYPES=Object.keys(TRAFFIC_DIM);
const paintMat=new THREE.MeshStandardMaterial({color:"#ffffff",roughness:.35,metalness:.22});
const trimMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.07});
const shadowMat=new THREE.MeshBasicMaterial({color:"#222921",transparent:true,opacity:.22,depthWrite:false});
const shadowGeo=new THREE.CircleGeometry(1,24).rotateX(-Math.PI/2);
const brakeGeo=new THREE.BoxGeometry(1,1,1),brakeMat=new THREE.MeshBasicMaterial({color:"#ff443d",toneMapped:false});

function models(kind){
 const [w,l]=TRAFFIC_DIM[kind],paint=[],trim=[];
 const add=(p,s,color,shape="box",rot=[0,0,0],target=trim)=>{
   let g=shape==="wheel"?new THREE.CylinderGeometry(.5,.5,1,12):shape==="ball"?new THREE.SphereGeometry(.5,12,8):shape==="round"?new RoundedBoxGeometry(1,1,1,1,.17):new THREE.BoxGeometry(1,1,1);
   g.scale(...s);g.rotateX(rot[0]);g.rotateY(rot[1]);g.rotateZ(rot[2]);g.translate(...p);
   if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}
   if(target===trim){const c=new THREE.Color(color),a=new Float32Array(g.attributes.position.count*3);for(let i=0;i<a.length;i+=3){a[i]=c.r;a[i+1]=c.g;a[i+2]=c.b;}g.setAttribute("color",new THREE.BufferAttribute(a,3));}
   target.push(g);
 };
 const body=(p,s,shape="round")=>add(p,s,null,shape,[0,0,0],paint);
 const wheel=(x,z,r=.34,width=.25)=>{
   add([x,r,z],[r*2,width,r*2],"#232526","wheel",[0,0,Math.PI/2]);
   add([x+Math.sign(x)*width*.51,r,z],[r*1.25,.025,r*1.25],"#b9bab3","wheel",[0,0,Math.PI/2]);
   add([x+Math.sign(x)*width*.54,r,z],[r*.48,.03,r*.48],"#565c60","wheel",[0,0,Math.PI/2]);
 };
 const lights=(height=.65)=>{for(const s of [-1,1]){
   add([s*w*.31,height,-l/2+.035],[w*.26,.16,.06],"#f2edcf","round");
   add([s*w*.34,height,l/2-.028],[w*.2,.18,.07],"#a92e26","round");
 }add([0,height-.21,l/2],[w*.32,.15,.055],"#e7e8d8");};
 if(kind==="car"){
   body([0,.58,.03],[w,.62,l],"round");body([0,1.11,.35],[w*.88,.56,l*.55],"round");
   add([0,1.04,-l*.12],[w*.79,.52,.06],"#45616c","round",[.52,0,0]);
   add([0,1.05,l*.33],[w*.79,.48,.06],"#3f535e","round",[-.5,0,0]);
   for(const s of [-1,1]){
     for(const z of [-.18,.82])add([s*w*.448,1.09,z],[.025,.4,l*.17],"#3e5661","round");
     add([s*w*.47,.8,.57],[.035,.07,.23],"#b6b6ae");
     body([s*w*.59,1.0,-.7],[.24,.15,.29]);
   }
   add([0,.42,-l/2],[w*.91,.21,.14],"#313a3b","round");
   add([0,.58,-l/2-.02],[w*.45,.24,.055],"#252a2d","round");
   add([0,.38,l/2],[w*.92,.22,.16],"#43494b","round");lights(.69);
   for(const s of [-1,1])for(const z of [-l*.30,l*.3])wheel(s*w*.48,z);
 }else if(kind==="truck"){
   body([0,.71,0],[w*.99,.51,l],"round");body([0,1.58,-l*.31],[w,2.0,l*.32],"round");
   add([0,2.02,-l/2+.1],[w*.83,.6,.075],"#47616a","round");add([0,1.1,-l/2+.07],[w*.79,.36,.12],"#303638","round");
   for(const s of [-1,1]){
     add([s*w*.508,2.0,-l*.31],[.03,.63,l*.19],"#41606b","round");
     add([s*w*.6,2.2,-l*.39],[.3,.24,.14],"#d6bc8d");
   }
   add([0,1.55,l*.12],[w*.96,1.98,l*.59],"#aa8b68");
   add([0,2.57,l*.12],[w,.15,l*.61],"#8b7560","round");
   for(let i=0;i<6;i++)for(const s of [-1,1])add([s*w*.492,1.54,-l*.14+i*l*.095],[.055,1.82,.07],"#816c50");
   for(const s of [-1,1])for(const h of [1.16,1.95])add([s*w*.50,h,l*.12],[.06,.17,l*.58],h>1.4?"#446954":"#a65135");
   for(const s of [-1,1])for(let n=0;n<5;n++){
     add([s*w*.51,1.55,l*.33-n*.55],[.07,.32,.31],["#f2c44d","#5ab2b4","#b64a6c","#418a58","#e4daaf"][n],"box",[s*.1,0,0]);
   }
   add([0,2.71,-l*.28],[w*.91,.16,.75],"#c43b35");add([0,2.87,-l*.28],[w*.82,.16,.4],"#eac552");
   lights(.89);for(const s of [-1,1])for(const z of [-l*.34,l*.22,l*.37])wheel(s*w*.49,z,.45,.37);
 }else if(kind==="bus"||kind==="van"){
   const bus=kind==="bus",h=bus?2.85:2.23;
   body([0,h*.53,0],[w,h*.86,l],"round");
   add([0,h*.72,-l/2+.095],[w*.85,h*.34,.075],"#47616a","round",[.13,0,0]);
   add([0,h*.72,l/2-.055],[w*.79,h*.28,.06],"#465c63","round");
   const n=bus?5:3;
   for(const s of [-1,1]){for(let i=0;i<n;i++)add([s*w*.504,h*.72,-l*.33+i*l*.68/(n-1)],[.03,h*.29,l*.72/n],"#39535d","round");add([s*w*.51,h*.46,.1],[.025,.16,l*.91],"#d6c38c");}
   add([0,.48,-l/2+.015],[w*.93,.3,.14],"#3a4245","round");lights(.77);
   for(const s of [-1,1])for(const z of [-l*.34,l*.31])wheel(s*w*.48,z,bus?.46:.37,bus?.34:.26);
 }else if(kind==="rickshaw"){
   body([0,.59,.2],[w,.68,l*.88]);add([0,1.43,.3],[w*.96,1.32,l*.69],"#d4a63d","round");
   add([0,1.52,-l*.32],[w*.75,.77,.04],"#527580","round",[.16,0,0]);add([0,1.86,.24],[w, .20,l*.75],"#3c493e","round");
   for(const s of [-1,1]){add([s*w*.49,1.42,.28],[.04,.64,l*.38],"#273f3f","round");wheel(s*w*.47,l*.28,.29,.2);}
   wheel(0,-l*.36,.29,.15);add([0,.81,-l*.46],[.36,.26,.1],"#eee4c0","round");lights(.67);
 }else{
   add([0,.72,0],[.31,.35,.61],"#3b4445");body([0,1.04,-.11],[.38,.35,.67],"round");
   add([0,1.01,.42],[.45,.16,.59],"#272e30","round");wheel(0,-.73,.32,.16);wheel(0,.77,.32,.17);
   add([0,1.45,-.04],[.43,.65,.32],"#68594a","round");add([0,1.91,-.13],[.42,.45,.42],"#c3c5bd","ball");
   add([0,1.05,-.69],[.4,.18,.1],"#eee3be","round");
 }
 const a=mergeGeometries(paint),b=mergeGeometries(trim);paint.forEach(g=>g.dispose());trim.forEach(g=>g.dispose());return {paint:a,trim:b};
}
export default function TrafficFleet({source,playerId,quality}){
 const assets=useMemo(()=>Object.fromEntries(TYPES.map(t=>[t,models(t)])),[]);
 const refs=useRef({}),smooth=useRef(new Map());
 const dummy=useMemo(()=>new THREE.Object3D(),[]),col=useMemo(()=>new THREE.Color(),[]);
 useEffect(()=>()=>Object.values(assets).forEach(a=>{a.paint.dispose();a.trim.dispose();}),[assets]);
 useFrame((_,dt)=>{
   const game=source.current,own=game?.riders.find(r=>r.id===playerId)||game?.riders[0];if(!game||!own)return;
   const buckets=Object.fromEntries(TYPES.map(t=>[t,[]])),range=quality==="low"?97:quality==="medium"?137:168;
   for(const v of game.traffic){
     if(Math.abs(v.x-own.x)>range||Math.abs(v.z-own.z)>range)continue;
     const old=smooth.current.get(v.id)||{x:v.x,z:v.z,yaw:v.yaw},a=1-Math.exp(-dt*22);
     if(Math.hypot(v.x-old.x,v.z-old.z)>9){old.x=v.x;old.z=v.z;old.yaw=v.yaw;}
     old.x=THREE.MathUtils.lerp(old.x,v.x,a);old.z=THREE.MathUtils.lerp(old.z,v.z,a);old.yaw+=Math.atan2(Math.sin(v.yaw-old.yaw),Math.cos(v.yaw-old.yaw))*a;smooth.current.set(v.id,old);
     buckets[v.kind].push({v,...old});
   }
   for(const type of TYPES){
     const r=refs.current[type];if(!r?.paint||!r.trim||!r.shadow)continue;
     const entries=buckets[type].sort((a,b)=>Math.hypot(a.x-own.x,a.z-own.z)-Math.hypot(b.x-own.x,b.z-own.z)).slice(0,64);
     const [w,l]=TRAFFIC_DIM[type];r.paint.count=r.trim.count=r.shadow.count=entries.length;let lit=0;
     entries.forEach((e,i)=>{
       dummy.position.set(e.x,0,e.z);dummy.scale.set(1,1,1);dummy.rotation.set(0,e.yaw,0);dummy.updateMatrix();
       r.paint.setMatrixAt(i,dummy.matrix);r.trim.setMatrixAt(i,dummy.matrix);r.paint.setColorAt(i,col.set(e.v.color));
       dummy.position.y=.037;dummy.scale.set(w*.65,1,l*.53);dummy.updateMatrix();r.shadow.setMatrixAt(i,dummy.matrix);
       if(r.brake&&e.v.braking){
         const h=type==="truck"?.89:type==="bus"||type==="van"?.77:type==="rickshaw"?.67:type==="car"?.69:.75;
         for(const side of [-1,1]){
           const u=side*w*.34,z=l/2+.012;
           dummy.position.set(e.x+Math.cos(e.yaw)*u+Math.sin(e.yaw)*z,h,e.z-Math.sin(e.yaw)*u+Math.cos(e.yaw)*z);
           dummy.scale.set(w*.17,.16,.035);dummy.updateMatrix();r.brake.setMatrixAt(lit++,dummy.matrix);
         }
       }
     });
     if(r.brake){r.brake.count=lit;r.brake.instanceMatrix.needsUpdate=true;}
     for(const m of [r.paint,r.trim,r.shadow])m.instanceMatrix.needsUpdate=true;
     if(r.paint.instanceColor)r.paint.instanceColor.needsUpdate=true;
   }
 });
 return <group>{TYPES.map(t=><group key={t}>
   <instancedMesh ref={m=>{(refs.current[t] ||= {}).paint=m;}} args={[assets[t].paint,paintMat,64]} frustumCulled={false} count={0} castShadow={quality!=="low"} receiveShadow dispose={null}/>
   <instancedMesh ref={m=>{(refs.current[t] ||= {}).trim=m;}} args={[assets[t].trim,trimMat,64]} frustumCulled={false} count={0} castShadow={quality!=="low"} receiveShadow dispose={null}/>
   <instancedMesh ref={m=>{(refs.current[t] ||= {}).brake=m;}} args={[brakeGeo,brakeMat,128]} frustumCulled={false} count={0} dispose={null}/>
   <instancedMesh ref={m=>{(refs.current[t] ||= {}).shadow=m;}} args={[shadowGeo,shadowMat,64]} frustumCulled={false} count={0} dispose={null}/>
 </group>)}</group>;
}
