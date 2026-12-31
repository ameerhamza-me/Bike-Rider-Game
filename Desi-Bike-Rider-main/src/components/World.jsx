import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { X_ROADS, Z_ROADS, LIMIT, roadHalf, streetSegments, getCity, toWorld, streetHalf, worldYaw, isRoad } from "../shared/cityMap.js";

import {hazardsFor} from "../shared/simulation.js";
import City from "./City.jsx";
import MetroCity from "./MetroCity.jsx";
import TrafficFleet from "./TrafficFleet.jsx";
import RiderBike from "./RiderBike.jsx";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { useThree } from "@react-three/fiber";

function Part({p,s,c,rot,shape="box",shadow=true}){
  return <mesh position={p} scale={s} rotation={rot} castShadow={shadow}>
    {shape==="ball"?<sphereGeometry args={[1,12,8]}/>:shape==="cylinder"?<cylinderGeometry args={[1,1,1,12]}/>:<boxGeometry args={[1,1,1]}/>}
    <meshStandardMaterial color={c} roughness={.75}/>
  </mesh>;
}
function Atmosphere({night}){
  const ref=useRef();
  const uniform=useMemo(()=>({night:{value:night?1:0}}),[]);
  uniform.night.value=night?1:0;
  useFrame(({camera})=>{if(ref.current)ref.current.position.copy(camera.position);});
  return <mesh ref={ref} scale={220} renderOrder={-999} frustumCulled={false}>
    <sphereGeometry args={[1,32,20]}/>
    <shaderMaterial uniforms={uniform} side={THREE.BackSide} depthWrite={false} toneMapped={false}
      vertexShader={`varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z=gl_Position.w;}`}
      fragmentShader={`varying vec3 dir; uniform float night;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(dir); float h=max(0.,d.y); vec3 horizon=mix(vec3(.78,.83,.84),vec3(.17,.23,.22),night); vec3 zenith=mix(vec3(.23,.51,.78),vec3(.026,.055,.13),night); vec3 color=mix(horizon,zenith,pow(h,.55)); vec3 sun=normalize(vec3(-.53,.62,.51)); float s=max(0.,dot(d,sun));color+=vec3(1.,.78,.43)*pow(s,34.)*.18*(1.-night);color+=vec3(1.,.93,.72)*smoothstep(.9992,.9998,s)*.7*(1.-night);
      vec2 uv=d.xz/(max(.06,d.y)+.24)*4.5;float cl=noise(uv)*.6+noise(uv*2.2)*.26+noise(uv*5.)*.14;float cloud=smoothstep(.57,.75,cl)*smoothstep(.045,.24,h)*(1.-night);color=mix(color,vec3(.94,.94,.90),cloud*.58);gl_FragColor=vec4(color,1.);}`} />
  </mesh>;
}
function Reflections({quality,night}){
 const {gl,scene}=useThree();
 useEffect(()=>{
   if(quality!=="high")return;
   const generator=new THREE.PMREMGenerator(gl);
   const room=new RoomEnvironment(),target=generator.fromScene(room,.06);
   scene.environment=target.texture;scene.environmentIntensity=night?.23:.58;
   return ()=>{scene.environment=null;target.dispose();generator.dispose();room.dispose();};
 },[gl,scene,quality,night]);return null;
}
// Route ribbon and arrowheads are generated from the same legal road path as the minimap.
function RouteTrail({navigation}){
  const geo=useMemo(()=>{
    const all=navigation?.points||[],points=[],vertices=[];let travelled=0;for(let i=0;i<all.length;i++){points.push(all[i]);if(i)travelled+=Math.hypot(all[i].x-all[i-1].x,all[i].z-all[i-1].z);if(travelled>230)break;}
    const tri=(a,b,c)=>vertices.push(...a,...b,...c);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len<.2)continue;
      const ux=dx/len,uz=dz/len,px=-uz,pz=ux,y=.075;
      const v=(x,z,w)=>[x+px*w,y,z+pz*w];
      tri(v(a.x,a.z,-.22),v(a.x,a.z,.22),v(b.x,b.z,.22));
      tri(v(a.x,a.z,-.22),v(b.x,b.z,.22),v(b.x,b.z,-.22));
      for(let t=6;t<len-1;t+=11){
        const x=a.x+ux*t,z=a.z+uz*t;
        const tip=[x+ux*1.3,y+.02,z+uz*1.3],back=v(x-ux*.78,z-uz*.78,0);
        tri(tip,v(x-ux*.8,z-uz*.8,-.9),back);tri(tip,back,v(x-ux*.8,z-uz*.8,.9));
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));g.computeBoundingSphere();return g;
  },[navigation?.points]);
  useEffect(()=>()=>geo.dispose(),[geo]);
  if(!navigation?.points?.length)return null;
  return <mesh geometry={geo}><meshBasicMaterial color={navigation.stage==="drop"?"#7cffab":navigation.stage==="chase"?"#ff9d60":"#ffe46c"} side={THREE.DoubleSide} depthWrite={false} transparent opacity={.91}/></mesh>;
}
function RoadTurn({source,playerId,navigation}){
 const ref=useRef();
 const texture=useMemo(()=>{const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d");x.strokeStyle="#ffdb58";x.fillStyle="#ffdb58";x.lineWidth=27;x.lineCap="round";x.beginPath();x.moveTo(73,225);x.lineTo(73,90);x.arc(128,90,55,Math.PI,Math.PI*2);x.lineTo(183,185);x.stroke();x.beginPath();x.moveTo(145,177);x.lineTo(221,177);x.lineTo(183,237);x.closePath();x.fill();return new THREE.CanvasTexture(c);},[]);
 useEffect(()=>()=>texture.dispose(),[texture]);
 useFrame(()=>{const g=source.current,r=g.riders.find(p=>p.id===playerId);if(!ref.current||!r)return;ref.current.visible=navigation?.turn==="around";ref.current.position.set(r.x-Math.sin(r.yaw)*7,.095,r.z-Math.cos(r.yaw)*7);ref.current.rotation.set(-Math.PI/2,r.yaw,0,"YXZ");});
 return <mesh ref={ref}><planeGeometry args={[4.5,5.5]}/><meshBasicMaterial map={texture} transparent depthWrite={false} side={THREE.DoubleSide}/></mesh>;
}
function NightHeadlight({source,playerId}){
 const ref=useRef(),lamp=useRef(),target=useMemo(()=>new THREE.Object3D(),[]);
 const tex=useMemo(()=>{const c=document.createElement("canvas");c.width=128;c.height=256;const x=c.getContext("2d"),g=x.createLinearGradient(0,256,0,0);g.addColorStop(0,"rgba(255,237,176,.78)");g.addColorStop(1,"rgba(255,237,176,0)");x.fillStyle=g;x.beginPath();x.moveTo(59,256);x.lineTo(69,256);x.lineTo(128,0);x.lineTo(0,0);x.closePath();x.fill();return new THREE.CanvasTexture(c);},[]);
 useEffect(()=>()=>tex.dispose(),[tex]);
 useFrame(()=>{const r=source.current.riders.find(p=>p.id===playerId);if(!r||!ref.current)return;ref.current.position.set(r.x,0,r.z);ref.current.rotation.y=r.yaw;ref.current.visible=!r.crash;});
 return <group ref={ref}><primitive object={target} position={[0,.1,-15]}/><spotLight ref={lamp} position={[0,1.2,-1.4]} target={target} color="#ffe8ad" intensity={32} distance={28} angle={.37} penumbra={.75}/><mesh position={[0,.045,-8.1]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[10,14]}/><meshBasicMaterial map={tex} transparent opacity={.36} depthWrite={false} blending={THREE.AdditiveBlending}/></mesh></group>;
}
function RoadHazards({cityId}){
 const ref=useRef(),hazards=useMemo(()=>hazardsFor(cityId),[cityId]);
 useLayoutEffect(()=>{if(!ref.current)return;const o=new THREE.Object3D(),col=new THREE.Color();hazards.forEach((h,i)=>{o.position.set(h.x,.045,h.z);o.rotation.y=h.yaw;o.scale.set(h.width,h.kind==="breaker"?.11:.021,h.kind==="breaker"?1:.95);o.updateMatrix();ref.current.setMatrixAt(i,o.matrix);ref.current.setColorAt(i,col.set(h.kind==="breaker"?"#c7aa54":"#4b4a43"));});ref.current.instanceMatrix.needsUpdate=true;ref.current.instanceColor.needsUpdate=true;ref.current.computeBoundingSphere();},[hazards]);
 return <instancedMesh ref={ref} args={[undefined,undefined,hazards.length]}><boxGeometry/><meshStandardMaterial roughness={.95}/></instancedMesh>;
}
function DriftDust({source,playerId}){
 const ref=useRef(),state=useRef({cursor:0,t:0}),particles=useMemo(()=>Array.from({length:24},()=>({x:0,z:0,t:0})),[]),o=useMemo(()=>new THREE.Object3D(),[]);
 useFrame((_,dt)=>{const r=source.current.riders.find(x=>x.id===playerId);if(!r||!ref.current)return;const st=state.current;st.t+=dt;if(r.drifting&&st.t>.04){st.t=0;const p=particles[st.cursor++%particles.length];p.x=r.x+Math.sin(r.yaw);p.z=r.z+Math.cos(r.yaw);p.t=.55;}
 particles.forEach((p,i)=>{p.t=Math.max(0,p.t-dt);o.position.set(p.x,.19+(1-p.t)*.2,p.z);o.scale.setScalar(p.t>0?.12+(1-p.t)*.38:0);o.updateMatrix();ref.current.setMatrixAt(i,o.matrix);});ref.current.instanceMatrix.needsUpdate=true;});
 return <instancedMesh ref={ref} args={[undefined,undefined,particles.length]} frustumCulled={false}><sphereGeometry args={[1,6,4]}/><meshBasicMaterial color="#cfcec5" transparent opacity={.22} depthWrite={false}/></instancedMesh>;
}
function Marker({source,type,playerId}){
  const ref=useRef(),spin=useRef();
  useFrame((state)=>{
    const g=source.current;if(!g||!ref.current)return;
    const holder=g.riders.find(r=>r.id===g.parcel.holder);
    if(g.options.mode==="rush"){
      const me=g.riders.find(r=>r.id===playerId),job=g.route.jobs?.[me?.rushStage];
      const pos=type==="parcel"&&!me?.carrying?job?.pickup:type==="drop"&&me?.carrying?job?.drop:null;
      ref.current.visible=!!pos;
      if(pos)ref.current.position.set(pos.x,0,pos.z);
      if(spin.current){spin.current.rotation.y=state.clock.elapsedTime;spin.current.position.y=3+Math.sin(state.clock.elapsedTime*3)*.25;}
      return;
    }
    if(type==="parcel"){ref.current.visible=g.options.mode!=="free"&&!holder;ref.current.position.set(g.parcel.x,0,g.parcel.z);}
    else if(type==="drop"){ref.current.visible=g.options.mode==="race"&&g.parcel.holder===playerId;ref.current.position.set(g.route.drop.x,0,g.route.drop.z);}
    else{ref.current.visible=g.options.mode!=="free"&&!!holder&&holder.id!==playerId;if(holder)ref.current.position.set(holder.x,0,holder.z);}
    if(spin.current){spin.current.rotation.y=state.clock.elapsedTime;spin.current.position.y=3+Math.sin(state.clock.elapsedTime*3)*.25;}
  });
  const color=type==="parcel"?"#ffe46c":type==="drop"?"#7cffab":"#ff9d60";
  const map=useMemo(()=>{
    const c=document.createElement("canvas");c.width=512;c.height=128;const ctx=c.getContext("2d");
    ctx.fillStyle="#102620";ctx.roundRect(3,3,506,122,24);ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=7;ctx.stroke();
    ctx.font="bold 46px Arial";ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(type==="parcel"?"PICK UP":type==="drop"?"DELIVER":"CHASE",256,64);
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
  },[type,color]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <group ref={ref}>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.17,0]}><ringGeometry args={[2.25,3.25,40]}/><meshBasicMaterial color={color} side={THREE.DoubleSide}/></mesh>
    <mesh position={[0,4.5,0]}><cylinderGeometry args={[.22,.48,9,12]}/><meshBasicMaterial color={color} transparent opacity={.36} depthWrite={false}/></mesh>
    <group ref={spin}><mesh><octahedronGeometry args={[.95,0]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.9}/></mesh></group>
    <sprite position={[0,8,0]} scale={[6.6,1.65,1]}><spriteMaterial map={map} transparent depthTest={false}/></sprite>
  </group>;
}
function Collectibles({source,playerId,itemCount}){
 const powers=useRef(),coins=useRef(),o=useMemo(()=>new THREE.Object3D(),[]),color=useMemo(()=>new THREE.Color(),[]);
 const palette={boost:"#ffd465",shield:"#82ddf8",slick:"#d98be9",pulse:"#ff9a6d",coin:"#ffcf42"};
 useFrame(state=>{
   const g=source.current,me=g.riders.find(r=>r.id===playerId)||g.riders[0];if(!me||!powers.current||!coins.current)return;
   let a=0,b=0;const t=state.clock.elapsedTime;
   for(const item of g.items){
     if(item.next>g.elapsed||Math.abs(item.x-me.x)>140||Math.abs(item.z-me.z)>140)continue;
     const coin=item.type==="coin",mesh=coin?coins.current:powers.current,n=coin?b++:a++;
     o.position.set(item.x,1.25+Math.sin(t*3)*.18,item.z);o.rotation.set(coin?Math.PI/2:0,t*1.4,0,"YXZ");o.scale.setScalar(1);o.updateMatrix();
     mesh.setMatrixAt(n,o.matrix);mesh.setColorAt(n,color.set(palette[item.type]||"#efc672"));
   }
   for(const [mesh,count] of [[powers.current,a],[coins.current,b]]){mesh.count=count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 });
 return <><instancedMesh key={"p"+itemCount} ref={powers} args={[undefined,undefined,Math.max(1,itemCount)]} frustumCulled={false}><octahedronGeometry args={[.8,0]}/><meshStandardMaterial color="#ffffff" emissive="#aa9661" emissiveIntensity={.35}/></instancedMesh><instancedMesh key={"c"+itemCount} ref={coins} args={[undefined,undefined,Math.max(1,itemCount)]} frustumCulled={false}><cylinderGeometry args={[.52,.52,.16,16]}/><meshStandardMaterial color="#ffffff" metalness={.45} roughness={.34} emissive="#a77c2a" emissiveIntensity={.45}/></instancedMesh></>;
}
function Pedestrian({index,source,playerId,cityId}){
  const ref=useRef(),left=useRef(),right=useRef();
  const color=["#ab6651","#507d9c","#e2b965","#5e9384","#987ca7"][index%5];
  useFrame(state=>{
    if(!ref.current)return;
    const time=source.current?.elapsed??state.clock.elapsedTime;
    const c=getCity(cityId),axis=index%2===0?"x":"z",side=index%3===0?1:-1;
    const rider=source.current?.riders?.find(r=>r.id===playerId)||source.current?.riders?.[0];
    let i,street,range;
    if(c.id==="classic"){i=(index*3+7)%X_ROADS.length;street=(axis==="x"?X_ROADS:Z_ROADS)[i];const segs=streetSegments(axis);range=segs[(index*7+7)%segs.length];}
    else{
      const a=axis==="x"?c.x:c.z,b=axis==="x"?c.z:c.x;
      // Reserve predictable sidewalks in the busiest central districts.
      i=8+index%5;street=a[i];const j=8+Math.floor(index/5)%5;
      range=[b[j]+streetHalf(c,axis==="x"?"z":"x",j)+3,b[j+1]-streetHalf(c,axis==="x"?"z":"x",j+1)-3];
    }
    const len=range[1]-range[0],phase=(index*11+time*1.15)%(len*2),reverse=phase>len;
    const walk=range[0]+(reverse?2*len-phase:phase),off=street+side*(streetHalf(c,axis,i)+1.1);
    const p=axis==="x"?toWorld(c,off,walk):toWorld(c,walk,off);
    ref.current.position.set(p.x,.24,p.z);ref.current.rotation.y=axis==="x"?worldYaw(c,off,walk,0,reverse?1:-1):worldYaw(c,walk,off,reverse?-1:1,0);
    ref.current.visible=!rider||Math.hypot(ref.current.position.x-rider.x,ref.current.position.z-rider.z)<70;
    left.current.rotation.x=Math.sin(time*6+index)*.33;
    right.current.rotation.x=-Math.sin(time*6+index)*.33;
  });
  return <group ref={ref}>
    <Part p={[0,1.22,0]} s={[.36,.57,.24]} c={color} shadow={false}/>
    <Part p={[0,1.67,0]} s={[.16,.19,.16]} c="#bb906a" shape="ball" shadow={false}/>
    <Part p={[0,1.79,0]} s={[.16,.08,.16]} c="#514038" shape="ball" shadow={false}/>
    <group ref={left} position={[-.11,.96,0]}><Part p={[0,-.32,0]} s={[.15,.59,.16]} c="#343e47" shadow={false}/></group>
    <group ref={right} position={[.11,.96,0]}><Part p={[0,-.32,0]} s={[.15,.59,.16]} c="#343e47" shadow={false}/></group>
  </group>;
}
export default function World({source,ids,playerId,quality,night,trafficCount,itemCount,cityId,preview,advance,cameraMode,navigation}){
  const light=useRef(),goal=useRef(new THREE.Vector3()),look=useRef(new THREE.Vector3()),target=useRef(new THREE.Vector3());
  const lastRider=useRef(null),camYaw=useRef(0);
  const invalidate=useThree(s=>s.invalidate);
  useEffect(()=>{if(!preview)return;const timer=setInterval(invalidate,60);invalidate();return()=>clearInterval(timer);},[preview,invalidate]);
  useFrame((state,dt)=>{
    advance(dt);
    const r=source.current?.riders?.find(p=>p.id===playerId)||source.current?.riders?.[0];
    if(!r)return;
    const crash=r.crash,t=crash?source.current.elapsed-crash.start:0;
    const hitAge=source.current.elapsed-(r.shakeAt??-100);const shake=crash?Math.sin(t*48)*Math.max(0,1-t/.55)*.22:hitAge<.32?Math.sin(hitAge*56)*(.32-hitAge)*.4:0;
    const v=Math.abs(r.speed),boosting=r.boost>source.current.elapsed;
    if(lastRider.current!==r.id)camYaw.current=r.yaw;
    camYaw.current+=Math.atan2(Math.sin(r.yaw-camYaw.current),Math.cos(r.yaw-camYaw.current))*(1-Math.exp(-7*Math.min(dt,.1)));
    const yaw=preview?r.yaw:camYaw.current;
    const rear=preview?5.9:crash?7.8:cameraMode.current?4.9:7.1+Math.max(0,v-11)*.14,side=preview?4.1:crash?(crash.side||1)*2.4:1.05;
    const followY=preview?3.45:crash?3.8:cameraMode.current?2.6:3.45+v*.018;
    goal.current.set(r.x+Math.sin(yaw)*rear+Math.cos(yaw)*side+shake,followY,r.z+Math.cos(yaw)*rear-Math.sin(yaw)*side);
    if(!preview&&!isRoad(goal.current.x,goal.current.z,source.current.options.city)){
      // Keep the chase camera out of walls when following a sharp turn.
      const ox=goal.current.x-r.x,oz=goal.current.z-r.z;
      for(let scale=.85;scale>=.15;scale-=.15){
        if(isRoad(r.x+ox*scale,r.z+oz*scale,source.current.options.city)){goal.current.x=r.x+ox*scale;goal.current.z=r.z+oz*scale;break;}
      }
    }
    const ahead=preview?.2:crash?0:4.4+v*.10;
    target.current.set(r.x-Math.sin(r.yaw)*ahead-Math.cos(r.yaw)*(r.lean||0)*.8,preview?1.25:crash?.86:1.15,r.z-Math.cos(r.yaw)*ahead+Math.sin(r.yaw)*(r.lean||0)*.8);
    const fov=preview?55:56+v*.37+(boosting?3:0);const nextFov=THREE.MathUtils.lerp(state.camera.fov,fov,Math.min(1,dt*3.5));
    if(Math.abs(nextFov-state.camera.fov)>.04){state.camera.fov=nextFov;state.camera.updateProjectionMatrix();}
    if(preview){target.current.x-=Math.cos(r.yaw)*1.9;target.current.z+=Math.sin(r.yaw)*1.9;}
    if(lastRider.current!==r.id||state.camera.position.distanceTo(goal.current)>80){state.camera.position.copy(goal.current);look.current.copy(target.current);lastRider.current=r.id;}
    else {state.camera.position.lerp(goal.current,1-Math.exp(-6*dt));look.current.lerp(target.current,1-Math.exp(-9*dt));}
    state.camera.lookAt(look.current);if(!preview&&!crash)state.camera.rotateZ((r.lean||0)*.035);
    if(light.current){light.current.position.set(r.x-34,49,r.z+31);light.current.target.position.set(r.x,0,r.z);light.current.target.updateMatrixWorld();}
  },-1);
  return <>
    <color attach="background" args={[night?"#263247":"#a7bfc7"]}/>
    <fog attach="fog" args={[night?"#263449":"#b6d0d8",quality==="low"?45:quality==="medium"?62:80,quality==="low"?126:quality==="medium"?180:225]}/>
    <Atmosphere key={night?"night":"day"} night={night}/><Reflections quality={quality} night={night}/>
    <hemisphereLight args={[night?"#8ba9d5":"#e6ecdf","#89836d",night?.42:1.6]}/>
    <directionalLight ref={light} position={[-34,49,31]} color={night?"#c4d7ff":"#ffe0b2"} intensity={night?.27:2.55} castShadow={quality!=="low"} shadow-mapSize-width={quality==="high"?2048:1024} shadow-mapSize-height={quality==="high"?2048:1024} shadow-camera-left={-36} shadow-camera-right={36} shadow-camera-top={36} shadow-camera-bottom={-36} shadow-camera-near={1} shadow-camera-far={120} shadow-normalBias={.034} shadow-bias={-.00014}/>
    {cityId==="classic"?<City quality={quality} night={night} source={source} playerId={playerId}/>:<MetroCity key={cityId} cityId={cityId} quality={quality} night={night} source={source} playerId={playerId}/>}
    {ids.map(r=><RiderBike key={r.id+":"+r.bike} id={r.id} bikeId={r.bike} name={r.name} bot={r.bot} playerId={playerId} color={r.color} source={source} own={r.id===playerId} quality={quality}/>)}
    {trafficCount>0&&<TrafficFleet source={source} playerId={playerId} quality={quality}/>}
    {Array.from({length:quality==="low"?14:26},(_,i)=><Pedestrian key={i} index={i} source={source} playerId={playerId} cityId={cityId}/>)}
    <RoadHazards key={cityId} cityId={cityId}/><DriftDust source={source} playerId={playerId}/>{night&&<NightHeadlight source={source} playerId={playerId}/>}<RoadTurn source={source} playerId={playerId} navigation={navigation}/><RouteTrail navigation={navigation}/><Marker source={source} type="parcel" playerId={playerId}/><Marker source={source} type="drop" playerId={playerId}/><Marker source={source} type="carrier" playerId={playerId}/>
    <Collectibles source={source} playerId={playerId} itemCount={itemCount}/>
  </>;
}
