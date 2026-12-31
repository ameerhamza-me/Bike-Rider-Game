import React,{useMemo,useRef,useEffect,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {getCity,toWorld,toLogical,streetHalf,worldYaw,hasSignal,signalState,closestIndex,metroBuildingWidth} from "../shared/cityMap.js";
import {Batch,SignBatch,StreetPools,streetGlowTexture,texture,surfaceMaterial,signTexture,baseGeometries} from "./City.jsx";
const groups=["roads","paving","ground","boxes","glass","markings","trunks","leaves","contact","lights","signs"];
const colours={
 lahore:["#d9bb94","#c39e78","#b98567","#e1cfac","#b0a28c","#c6a986"],
 karachi:["#b7c4c3","#e0d4b9","#b1b4a7","#d9cdc3","#85a4aa","#adb8b8"],
 islamabad:["#d2d3c6","#b3c0bd","#c7b9a4","#ded8ca","#a5a99c","#b4c4b2"]
};
function random(seed){let n=seed>>>0;return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296}}
function tileData(c,i,j){
 const tile=Object.fromEntries(groups.map(k=>[k,[]])),rand=random(c.seed+i*3977+j*887),x=c.x[i],X=c.x[i+1],z=c.z[j],Z=c.z[j+1];
 const halfX=streetHalf(c,"x",i),halfZ=streetHalf(c,"z",j),right=streetHalf(c,"x",i+1),bottom=streetHalf(c,"z",j+1);
 const add=(key,p,s,col,r)=>tile[key].push({p,s,c:col,r});
 const box=(key,lx,y,lz,w,h,d,col,yaw=0)=>{
  const p=toWorld(c,lx,lz);add(key,[p.x,y,p.z],[w,h,d],col,[0,yaw,0]);
 };
 const strip=(key,axis,center,a,b,w,h,y,col,max=12)=>{
  if(b<=a)return;const n=Math.ceil((b-a)/max);
  for(let k=0;k<n;k++){
   const t=a+(b-a)*k/n,T=a+(b-a)*(k+1)/n;
   const p=axis==="x"?toWorld(c,center,t):toWorld(c,t,center),q=axis==="x"?toWorld(c,center,T):toWorld(c,T,center);
   add(key,[(p.x+q.x)/2,y,(p.z+q.z)/2],[w,h,Math.hypot(q.x-p.x,q.z-p.z)+.18],col,[0,Math.atan2(q.x-p.x,q.z-p.z),0]);
  }
 };
 const tree=(lx,lz,scale=1)=>{
  const p=toWorld(c,lx,lz),h=(3.3+rand()*1.7)*scale;
  add("trunks",[p.x,h*.45,p.z],[.23*scale,h*.9,.23*scale],"#72614c");
  for(let n=0;n<4;n++){const a=rand()*Math.PI*2,r=rand()*.8*scale,v=(1.1+rand()*.65)*scale;add("leaves",[p.x+Math.cos(a)*r,h+.3+rand()*.7,p.z+Math.sin(a)*r],[v,v*.85,v],["#587e42","#3c653b","#789450","#648247"][n],[.1,rand()*3,.1]);}
 };
 function road(axis,v,a,b,k,edgeStart,edgeEnd){
  const h=streetHalf(c,axis,k),main=h>=10.8,mainColour=main?"#9ea4aa":"#a5a7a7";
  strip("roads",axis,v,a,b,h*2,.08,-.04,mainColour,10);
  const A=a+edgeStart+.5,B=b-edgeEnd-.5;
  for(const side of [-1,1]){
   strip("paving",axis,v+side*(h+1.48),A,B,2.9,.20,.065,"#ded6c6",12);
   strip("boxes",axis,v+side*(h+.10),A,B,.22,.24,.11,"#c2c6bd",12);
   strip("markings",axis,v+side*(h-.40),A,B,.13,.02,.025,"#e7ddd0",12);
   const offsets=main?[3.6,7.2]:[3.6];
   for(const lane of offsets)if(lane<h-1)for(let t=A+2;t<B-4;t+=12)strip("markings",axis,v+side*lane,t,Math.min(t+5,B),.11,.016,.028,"#e6e7db");
   for(let t=A+13;t<B-5;t+=25){
    const pv=v+side*(h+1.8),p=axis==="x"?[pv,t]:[t,pv],yaw=axis==="x"?(side>0?-Math.PI/2:Math.PI/2):(side>0?Math.PI:0);
    if(rand()>.23)tree(p[0],p[1],c.id==="islamabad"?1.16:1);
    const q=toWorld(c,p[0],p[1]+(axis==="x"?5:0)),lx=q.x,lz=q.z;
    add("boxes",[lx,3.1,lz],[.11,6.2,.11],"#586461");
    add("boxes",[lx+Math.sin(yaw)*.6,6.15,lz+Math.cos(yaw)*.6],[.11,.10,1.2],"#53625f",[0,yaw,0]);
    add("lights",[lx+Math.sin(yaw)*1.15,6.10,lz+Math.cos(yaw)*1.15],[.38,.2,.7],"#f4dfb1",[0,yaw,0]);
   }
  }
  if((i+j)%3===0)for(const side of [-1,1])strip("boxes",axis,v+side*(h+1.7),A,B,.035,.035,5.8,"#303b3b",20);
  // Solid double centreline, with a distinct yellow median marking.
  if(main){for(const o of [-.16,.16])strip("markings",axis,v+o,A,B,.12,.016,.033,"#f4ce75");}
  else for(let t=A+3;t<B-4;t+=10)strip("markings",axis,v,t,Math.min(t+4,B),.14,.017,.031,"#eadcbf");
  // Zebra crossings, set-back stop bars, and small median planter sections.
  for(const t of [a+edgeStart-1.2,b-edgeEnd+1.2]){
   for(let u=-h+1;u<h-1;u+=1.4){
    const p=axis==="x"?[v+u,t]:[t,v+u];
    box("markings",p[0],.035,p[1],axis==="x"?.65:2,.018,axis==="x"?2:.65,"#f1eee3");
   }
  }
 }
 road("x",x,z,Z,i,halfZ,bottom);
 road("z",z,x,X,j,halfX,right);
 if(i===c.x.length-2)road("x",X,z,Z,i+1,halfZ,bottom);
 if(j===c.z.length-2)road("z",Z,x,X,j+1,halfX,right);
 const ax=x+halfX+3.2,bx=X-right-3.2,az=z+halfZ+3.2,bz=Z-bottom-3.2,w=bx-ax,d=bz-az,mx=(ax+bx)/2,mz=(az+bz)/2;
 const centerTown=Math.abs(i-10)+Math.abs(j-10)<5;
 const special=(i===11&&j===8)||(i===8&&j===11);
 const park=special||!centerTown&&((i*3+j*7+c.seed)%11===0||c.id==="islamabad"&&(i+j)%5===0);
 // Keep all ground in a street block; it is allowed to be an approximate flat rectangle.
 box(park?"ground":"paving",mx,.017,mz,w,.12,d,park?"#84a66c":"#c6bfad");
 if(park){
  box("paving",mx,.10,mz,w-7,.16,3.6,"#e3d5b8");box("paving",mx,.11,mz,3.6,.16,d-7,"#e3d5b8");
  for(let u=ax+10;u<bx-7;u+=16)for(let v=az+9;v<bz-8;v+=17)if(Math.abs(u-mx)>7&&Math.abs(v-mz)>7)tree(u,v,1.25);
  box("boxes",mx,.5,mz,8,.9,8,"#a0a89b");box("glass",mx,1,mz,7,.12,7,"#85bcc9");
  if(special){
   // A new, fictional civic monument in each region; no existing game's landmarks are used.
   const shade=c.id==="lahore"?"#b87a53":c.id==="karachi"?"#88b7bb":"#dad8c3";
   box("boxes",mx,1.05,mz,23,1.9,15,"#b7b7a4");
   for(const s of [-1,1]){
    box("boxes",mx+s*7,5.7,mz,4.5,10,5,shade);
    box("boxes",mx+s*7,10.9,mz,5.4,.9,5.8,"#d6c4a5");
    box("boxes",mx+s*7,12.,mz,3.8,1.5,4,shade);
   }
   box("boxes",mx,8.7,mz,14,2.5,5,shade);box("boxes",mx,10.2,mz,15,.6,5.7,"#c8b9a0");
   if(c.id==="islamabad")for(const s of [-1,1])box("boxes",mx+s*2.6,12.2,mz,4.8,3.1,4.8,"#e6e2d0",s*.1);
  }
 }else{
  const palettes=colours[c.id],shop=centerTown||(i*3+j)%4!==0,modern=c.id==="karachi"||(i+j)%5===0;
  const building=(lx,lz,alongX,frontSign,width,depth,idx)=>{
   const face=alongX?"z":"x",tone=palettes[Math.floor(rand()*palettes.length)],floors=modern?3+Math.floor(rand()*6):2+Math.floor(rand()*4);
   const h=3.05*floors,angle=alongX?worldYaw(c,lx,lz,0,1)+Math.PI:worldYaw(c,lx,lz,-1,0)-Math.PI/2;
   // Axis-aligned footprint in the logical block, transformed by the local road angle.
   const p=toWorld(c,lx,lz),yaw=alongX?Math.atan2(toWorld(c,lx+1,lz).z-p.z,toWorld(c,lx+1,lz).x-p.x)*-1:Math.atan2(toWorld(c,lx,lz+1).x-p.x,toWorld(c,lx,lz+1).z-p.z)+Math.PI/2;
   const loc=(u,y,v)=>[p.x+Math.cos(yaw)*u+Math.sin(yaw)*v,y,p.z-Math.sin(yaw)*u+Math.cos(yaw)*v];
   const B=(key,u,y,v,s,col)=>add(key,loc(u,y,v),s,col,[0,yaw,0]);
   const f=frontSign;
   B("contact",.5,.12,.3,[width+1.1,.012,depth+1.1],"#3b4437");
   B("boxes",0,h/2,0,[width,h,depth],tone);B("boxes",0,.28,0,[width+.25,.56,depth+.25],"#a59a84");
   B("boxes",0,h+.22,0,[width+.55,.43,depth+.55],modern?"#bdc3bb":"#e0d0b7");
   B("boxes",width*.2,h+1.25,-depth*.15,[2.7,2.1,2.5],"#b0a89a");
   B("trunks",-width*.28,h+1.06,depth*.2,[1,1.65,1],"#586363");
   if(modern)B("glass",0,h*.59,f*(depth/2+.031),[width*.83,h*.77,.06],"#7897a1");
   const columns=Math.max(2,Math.min(5,Math.floor(width/3.1)));
   for(let floor=1;floor<floors;floor++){
    const y=floor*3.05+1.45;
    B("boxes",0,floor*3.05,f*(depth/2+.07),[width+.16,.17,.18],"#e7decb");
    for(let k=0;k<columns;k++){
     const u=-width/2+(k+1)*width/(columns+1);
     B("glass",u,y,f*(depth/2+.14),[1.5,1.67,.06],modern?"#527584":"#536c73");
     B("boxes",u,y,f*(depth/2+.19),[.075,1.74,.065],"#e4dac6");
     if(!modern&&floor%2===1&&k%2===0){B("boxes",u,y-.94,f*(depth/2+.51),[2,.17,1.03],"#b0a08a");B("boxes",u,y-.53,f*(depth/2+1.0),[2,.6,.058],"#697b77");}
    }
   }
   // Detail the side elevations as well as the storefront so corner buildings don't look like blank blocks.
   for(const side of [-1,1]){
    for(let level=1;level<floors;level++){
     const h2=level*3.05+1.46;
     B("boxes",side*(width/2+.07),level*3.05,0,[.17,.15,depth+.13],"#dcd1ba");
     for(const q of [-depth*.30,0,depth*.30]){
      B("glass",side*(width/2+.095),h2,q,[.06,1.57,1.44],modern?"#678c9a":"#5a7378");
      B("boxes",side*(width/2+.135),h2-.81,q,[.24,.10,1.72],"#d6cdbb");
     }
    }
    B("boxes",side*(width/2+.05),1.15,0,[.18,2.1,2.1],"#72786c");
   }
   if(shop){
    for(let k=0;k<columns;k++)B("glass",-width/2+(k+1)*width/(columns+1),1.4,f*(depth/2+.12),[width/(columns+1)*.88,2.35,.09],"#43656a");
    B("boxes",0,2.74,f*(depth/2+.8),[width*.91,.17,1.7],[c.accent,"#405f63","#9d7650","#c28b46"][idx%4]);
    tile.signs.push({p:loc(0,3.53,f*(depth/2+.17)),w:Math.min(6.6,width*.79),h:1.10,yaw:yaw+(f<0?Math.PI:0),tile:(i*3+j+idx)%16});
   }else B("boxes",0,1.27,f*(depth/2+.07),[2.2,2.5,.17],"#5f6762");
  };
  // Buildings line every street, with a quieter, less detailed inner courtyard.
  let idx=0;
  const depth=17;
  for(const side of [-1,1]){
   for(let u=ax+15;u<bx-14;u+=20){const v=side<0?az+depth/2:bz-depth/2;building(u,v,true,side,metroBuildingWidth(c,i,j,idx),depth,idx++);}
   for(let v=az+depth+12;v<bz-depth-8;v+=21){
    const u=side<0?ax+depth/2:bx-depth/2;
    // Rotated facade faces the street on its corresponding side.
    building(u,v,false,side,metroBuildingWidth(c,i,j,idx),depth,idx++);
   }
  }
  for(let u=ax+38;u<bx-30;u+=44)for(let v=az+35;v<bz-30;v+=46){
   if(rand()<.25){tree(u,v,1.1);continue;}
   const h=modern?11+rand()*18:7+rand()*11;
   box("boxes",u,h/2,v,22,h,22,palettes[idx++%palettes.length]);
   box("boxes",u,h+.18,v,22.5,.3,22.5,"#c7c5b7");
  }
 }
 // Small independent chai stall and dhaba fixtures in the sidewalk area.
 if((i+j)%3===0){
   const u=x+halfX+1.55,v=z+halfZ+16;
   box("boxes",u,.68,v,1.15,1.35,3,"#825b3d");
   box("boxes",u,1.42,v,1.4,.13,3.15,"#d6c19c");
   for(let n=0;n<4;n++)box("boxes",u,1.56,v-1+n*.65,.23,.26,.23,"#c1b0a0");
   for(const q of [-1.5,1.5])box("boxes",u,1.95,v+q,.07,1.1,.07,"#524e3b");
   for(let k=0;k<7;k++)box("boxes",u,2.48,v-1.52+k*.5,2.4,.16,.5,k%2?"#f0d9a4":"#b7473c");
   box("boxes",u,2.27,v-1.7,2.42,.25,.08,"#a73e31");
   for(let k=0;k<3;k++)box("boxes",u+.56,.42,v-.86+k*.86,.64,.7,.66,["#b88043","#b28b45","#c1a36f"][k]);
   tile.signs.push({p:[toWorld(c,u,v).x-1.24,2.19,toWorld(c,u,v).z],w:2.8,h:.52,yaw:-Math.PI/2,tile:0});
 }
 // Elevated metro viaduct crossing main avenues. Ground-level streets remain fully drivable.
 if(j===10&&Math.abs(i-10)<5&&c.id!=="islamabad"){
  strip("boxes","z",z,x,X,8,.92,8.0,"#a6afb1",12);
  strip("boxes","z",z,x,X,8.15,.18,8.48,"#697b80",12);
  for(const q of [-1.6,1.6])strip("boxes","z",z+q,x,X,.12,.16,8.66,"#6f7779",12);
  for(const q of [-3.8,3.8])strip("boxes","z",z+q,x,X,.30,.8,8.7,"#d8dcd4",12);
  for(let u=x+halfX+23;u<X-right-12;u+=46){
   for(const side of [-1,1])box("boxes",u,3.7,z+side*(halfZ+1.3),.75,7.4,.75,"#a4aaac");
   box("boxes",u,7.38,z,1.15,.45,(halfZ+1.3)*2,"#b8bdbb");
  }
 }
 return tile;
}
function IntersectionSignal({c,i,j,source}){
 const refs=useRef([]),x=c.x[i],z=c.z[j],hx=streetHalf(c,"x",i),hz=streetHalf(c,"z",j);
 useFrame(()=>{
  const t=source.current?.elapsed||0;
  for(const entry of refs.current){if(!entry?.mesh)continue;const on=signalState(i,j,t,entry.axis)===entry.color;entry.mesh.material.emissiveIntensity=on?2:.015;entry.mesh.material.color.set(on?entry.color==="red"?"#ff3524":entry.color==="amber"?"#ffd13c":"#3cfa73":"#273434");}
 });
 return <group>{[[-1,1,"x"],[1,-1,"x"],[1,1,"z"],[-1,-1,"z"]].map(([sx,sz,axis],k)=>{
  const p=toWorld(c,x+sx*(hx+1.05),z+sz*(hz+1.05)),yaw=axis==="x"?(sz>0?0:Math.PI):(sx>0?Math.PI/2:-Math.PI/2);
  return <group key={k} position={[p.x,0,p.z]} rotation={[0,yaw,0]}>
    <mesh position={[0,2.15,0]}><cylinderGeometry args={[.075,.090,4.3,8]}/><meshStandardMaterial color="#536261"/></mesh>
    <mesh position={[0,4.0,0]}><boxGeometry args={[.44,1.17,.36]}/><meshStandardMaterial color="#253134"/></mesh>
    {["red","amber","green"].map((color,l)=><mesh key={color} ref={m=>{refs.current[k*3+l]={mesh:m,axis,color}}} position={[0,4.34-l*.34,.196]}><sphereGeometry args={[.13,12,8]}/><meshStandardMaterial color="#273434" emissive={color==="red"?"#ff2f17":color==="amber"?"#f6b72c":"#32d75b"} emissiveIntensity={.01}/></mesh>)}
  </group>
 })}</group>;
}
function Tile({c,i,j,source,quality,mats,signMap,night}){
 const data=useMemo(()=>tileData(c,i,j),[c,i,j]);
 return <group>
  {groups.filter(k=>k!=="signs").map(k=><Batch key={k} entries={data[k]} geometry={baseGeometries[k==="trunks"?"trunk":k==="leaves"?"leaves":"box"]} material={mats[k]} shadow={quality==="high"&&["boxes","leaves"].includes(k)} receive={k!=="markings"&&k!=="contact"}/>)}
  {night&&<StreetPools lights={data.lights} material={mats.pools}/>}<SignBatch entries={data.signs} map={signMap}/>
  {hasSignal(c,i,j)&&<IntersectionSignal c={c} i={i} j={j} source={source}/>}
 </group>;
}
function MetroTrain({c,source,playerId}){
 const ref=useRef();
 useFrame(()=>{
  const g=source.current,r=g?.riders.find(x=>x.id===playerId)||g?.riders[0];if(!r||!ref.current)return;
  const x=-56+((g.elapsed*12+850)%1480)-850,z=c.z[10],p=toWorld(c,x,z);
  ref.current.visible=Math.hypot(r.x-p.x,r.z-p.z)<320;ref.current.position.set(p.x,9.85,p.z);
  const q=toWorld(c,x+1,z);ref.current.rotation.y=-Math.atan2(q.z-p.z,q.x-p.x);
 });
 return <group ref={ref}>{[-17,0,17].map((offset,i)=><group key={i} position={[offset,0,0]}>
   <mesh castShadow><boxGeometry args={[16.7,2.45,3.2]}/><meshStandardMaterial color="#e7e6df" roughness={.55}/></mesh>
   <mesh position={[0,-.48,0]}><boxGeometry args={[16.9,.45,3.25]}/><meshStandardMaterial color={c.accent}/></mesh>
   <mesh position={[0,.9,0]}><boxGeometry args={[16.4,.21,3.28]}/><meshStandardMaterial color="#778f92"/></mesh>
   {[-1,1].map(side=>Array.from({length:7},(_,k)=><mesh key={side+":"+k} position={[-6.6+k*2.2,.33,side*1.615]}><boxGeometry args={[1.72,.91,.05]}/><meshStandardMaterial color="#365865" roughness={.22} metalness={.25}/></mesh>))}
 </group>)}</group>;
}
export default function MetroCity({cityId,source,playerId,quality,night}){
 const c=getCity(cityId),key=useRef(""),[tiles,setTiles]=useState([[9,9],[9,10],[10,9],[10,10]]);
 const {mats,signMap,textures}=useMemo(()=>{
  const a=texture("asphalt"),p=texture("paver"),g=texture("grass"),s=signTexture(),glow=streetGlowTexture();const mat=(roughness=.82,metalness=0)=>new THREE.MeshStandardMaterial({color:"#ffffff",roughness,metalness});
  return {signMap:s,textures:[a,p,g,s,glow],mats:{roads:surfaceMaterial(a,.20),paving:surfaceMaterial(p,.3),ground:surfaceMaterial(g,.17),boxes:mat(),glass:mat(.25,.28),markings:mat(.88),trunks:mat(.9),leaves:mat(.9),lights:new THREE.MeshBasicMaterial({color:night?"#fff1bb":"#bcb6a5",toneMapped:!night}),pools:new THREE.MeshBasicMaterial({map:glow,transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending}),contact:new THREE.MeshBasicMaterial({color:"#ffffff",transparent:true,opacity:.12,depthWrite:false})}};
 },[]);
 useEffect(()=>()=>{Object.values(mats).forEach(m=>m.dispose());textures.forEach(t=>t.dispose())},[mats,textures]);
 useFrame(()=>{
  const g=source.current,r=g?.riders.find(q=>q.id===playerId)||g?.riders[0];if(!r)return;
  const p=toLogical(c,r.x,r.z),range=quality==="low"?125:quality==="medium"?190:245;
  const out=[];
  for(let i=0;i<c.x.length-1;i++)if(c.x[i]<=p.x+range&&c.x[i+1]>=p.x-range)
    for(let j=0;j<c.z.length-1;j++)if(c.z[j]<=p.z+range&&c.z[j+1]>=p.z-range)out.push([i,j]);
  const k=c.id+"|"+out.map(a=>a.join(",")).join(";");
  if(k!==key.current&&out.length){key.current=k;setTiles(out);}
 });
 return <>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.13,0]} receiveShadow><planeGeometry args={[c.limit*2+700,c.limit*2+700]}/><meshStandardMaterial color={night?"#43584b":c.id==="karachi"?"#9d9c82":"#82946c"}/></mesh>
  {c.id!=="islamabad"&&<MetroTrain c={c} source={source} playerId={playerId}/>}
  {tiles.map(([i,j])=><Tile key={c.id+":"+i+":"+j} c={c} i={i} j={j} source={source} quality={quality} mats={mats} signMap={signMap} night={night}/>)}
 </>;
}
