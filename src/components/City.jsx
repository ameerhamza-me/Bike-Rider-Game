import React,{useMemo,useRef,useLayoutEffect,useEffect,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {X_ROADS,Z_ROADS,LIMIT,roadHalf,streetSegments,classicBuildingSize} from "../shared/cityMap.js";
const TAU=Math.PI*2;
const palettes=[["#c7a48a","#e2d1b3","#bd9680","#a2b5ad"],["#d6c8b3","#b1a89a","#c6b097","#c2af92"],["#8f999a","#b7bfc1","#9c9d97","#d1cfc8"],["#a08773","#c1a78e","#a5a391","#dbbf9c"]];
function rng(seed){let x=seed>>>0;return ()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};}
function texture(kind){
  const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d"),random=rng(1923);
  const im=x.createImageData(256,256);
  for(let i=0;i<im.data.length;i+=4){let v=kind==="asphalt"?130:kind==="paver"?191:kind==="grass"?146:211;v+=Math.round((random()-.5)*(kind==="asphalt"?23:26));im.data[i]=v;im.data[i+1]=kind==="grass"?Math.min(255,v+18):v;im.data[i+2]=kind==="grass"?v-20:v;im.data[i+3]=255;}
  x.putImageData(im,0,0);
  if(kind==="paver"){
    x.strokeStyle="#847e74";x.lineWidth=1.5;
    for(let y=0;y<256;y+=32){x.beginPath();x.moveTo(0,y);x.lineTo(256,y);x.stroke();for(let a=(y/32%2)*32;a<256;a+=64){x.beginPath();x.moveTo(a,y);x.lineTo(a,y+32);x.stroke();}}
  }
  if(kind==="asphalt"){for(let i=0;i<38;i++){const a=random()*256,b=random()*256;x.strokeStyle="rgba(38,36,34,.26)";x.lineWidth=.7;x.beginPath();x.moveTo(a,b);x.lineTo(a+random()*42,b+random()*30);x.lineTo(a+random()*55,b+random()*42);x.stroke();}}
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;
}
const shops=["CHAI CORNER","METRO MART","PARCEL HUB","CITY CAFE","GULLY BAKERS","FRESH FRUIT","MOTOR WORKS","COURIER STOP","RIVER MARKET","BOOK HOUSE","STREET GRILL","SUPER STORE","SOUTH DEPOT","DAILY DAIRY","BAZAAR POINT","STATION SHOP"];
function signTexture(){
  const c=document.createElement("canvas");c.width=1024;c.height=512;const x=c.getContext("2d");
  const colors=["#304b45","#a94731","#183b54","#805b23","#3e344b","#1f6356","#523f2b","#d28d37"];
  for(let i=0;i<16;i++){const a=(i%4)*256,b=Math.floor(i/4)*128;x.fillStyle=colors[i%8];x.fillRect(a,b,256,128);x.strokeStyle="#dcceb0";x.lineWidth=3;x.strokeRect(a+4,b+4,248,120);x.fillStyle="#fbf0d8";x.font="bold 24px Arial";x.textAlign="center";x.textBaseline="middle";x.fillText(shops[i],a+128,b+51,237);x.fillStyle="#dfd7b8";x.font="bold 20px Arial";x.fillText(["چائے اور ناشتہ","کھانا اور مشروبات","پارسل سروس","خوش آمدید"][i%4],a+128,b+88);}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
// Ground and façade materials use world-space tile UVs and original textures.
function surfaceMaterial(map,scale,color="#ffffff"){
  const m=new THREE.MeshStandardMaterial({color,roughness:.91});
  m.onBeforeCompile=shader=>{
    shader.uniforms.cityMap={value:map};shader.uniforms.cityScale={value:scale};
    shader.vertexShader="varying vec3 cityPosition;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvec4 cityP=vec4(position,1.0);\n#ifdef USE_INSTANCING\n cityP=instanceMatrix*cityP;\n#endif\ncityPosition=(modelMatrix*cityP).xyz;");
    shader.fragmentShader="uniform sampler2D cityMap; uniform float cityScale; varying vec3 cityPosition;\n"+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n diffuseColor.rgb *= texture2D(cityMap,cityPosition.xz*cityScale).rgb;");
  };
  m.customProgramCacheKey=()=>"city-surface";
  return m;
}
const baseGeometries={
  box:new THREE.BoxGeometry(1,1,1),
  trunk:new THREE.CylinderGeometry(.68,1,1,7),
  leaves:new THREE.IcosahedronGeometry(1,1),
  cone:new THREE.ConeGeometry(1,1,8)
};
function Batch({entries,geometry,material,shadow=false,receive=true}){
  const ref=useRef();
  useLayoutEffect(()=>{
    if(!ref.current)return;const o=new THREE.Object3D(),col=new THREE.Color();
    entries.forEach((e,i)=>{o.position.set(...e.p);o.rotation.set(...(e.r||[0,0,0]));o.scale.set(...e.s);o.updateMatrix();ref.current.setMatrixAt(i,o.matrix);ref.current.setColorAt(i,col.set(e.c));});
    ref.current.instanceMatrix.needsUpdate=true;if(ref.current.instanceColor)ref.current.instanceColor.needsUpdate=true;ref.current.computeBoundingSphere();
  },[entries]);
  useEffect(()=>{const m=ref.current;return ()=>m?.dispose();},[]);
  return entries.length?<instancedMesh ref={ref} args={[geometry,material,entries.length]} castShadow={shadow} receiveShadow={receive} dispose={null}/>:null;
}
const glowPlane=new THREE.PlaneGeometry(1,1);
function streetGlowTexture(){
 const c=document.createElement("canvas");c.width=c.height=64;const ctx=c.getContext("2d"),g=ctx.createRadialGradient(32,32,2,32,32,32);
 g.addColorStop(0,"rgba(255,225,165,.6)");g.addColorStop(.4,"rgba(255,221,146,.22)");g.addColorStop(1,"rgba(255,214,129,0)");ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
 return new THREE.CanvasTexture(c);
}
function StreetPools({lights,material}){
 const entries=useMemo(()=>lights.map(e=>({p:[e.p[0],.057,e.p[2]],s:[11,11,1],r:[-Math.PI/2,0,0],c:"#ffffff"})),[lights]);
 return <Batch entries={entries} geometry={glowPlane} material={material} receive={false}/>;
}
function SignBatch({entries,map}){
  const geo=useMemo(()=>{if(!entries.length)return null;const list=entries.map(e=>{
    const g=new THREE.PlaneGeometry(e.w,e.h),u=g.attributes.uv,tx=e.tile%4,ty=Math.floor(e.tile/4);
    for(let i=0;i<u.count;i++)u.setXY(i,(tx+.018+u.getX(i)*.964)/4,(3-ty+.018+u.getY(i)*.964)/4);
    g.rotateY(e.yaw);g.translate(...e.p);return g;
  });const g=mergeGeometries(list);list.forEach(a=>a.dispose());return g;},[entries]);
  useEffect(()=>()=>geo?.dispose(),[geo]);
  return geo?<mesh geometry={geo}><meshBasicMaterial map={map} toneMapped={false}/></mesh>:null;
}
const keys=["roads","paving","ground","contact","boxes","glass","markings","trunks","leaves","cones","lights","signs"];
function makeCity(){
  const chunks=new Map(),size=108;
  function chunk(x,z){let cx=Math.floor(x/size),cz=Math.floor(z/size),id=cx+","+cz;if(!chunks.has(id))chunks.set(id,{id,x:(cx+.5)*size,z:(cz+.5)*size,...Object.fromEntries(keys.map(k=>[k,[]]))});return chunks.get(id);}
  const add=(k,p,s,c,r)=>chunk(p[0],p[2])[k].push({p,s,c,r});
  const sign=(p,w,h,yaw,tile)=>chunk(p[0],p[2]).signs.push({p,w,h,yaw,tile});
  const tree=(x,z,seed,factor=1)=>{
    const rand=rng(seed+11),h=(2.8+rand()*1.45)*factor;
    add("contact",[x+.23,.213,z-.14],[2.75*factor,.013,2.1*factor],"#273128");
    add("trunks",[x,h*.47,z],[.22*factor,h*.94,.22*factor],"#73543b",[.03,0,.02]);
    const colors=["#526f3d","#68894d","#405e38","#79944f"];
    for(let i=0;i<4;i++){const a=i*TAU/4+rand()*.6,rr=i===0?0:.8*factor;const sc=(1.15+rand()*.45)*factor;add("leaves",[x+Math.cos(a)*rr,h+.55+rand()*.85,z+Math.sin(a)*rr],[sc,sc*.78,sc],colors[(seed+i)%4],[.1,rand()*3,.1]);}
  };
  const lamp=(x,z,yaw)=>{
    add("boxes",[x,2.55,z],[.095,5.1,.095],"#53605d");add("boxes",[x,.18,z],[.28,.36,.28],"#646c64");
    add("boxes",[x+Math.sin(yaw)*.55,5.1,z+Math.cos(yaw)*.55],[.09,.09,1.1],"#465654",[0,yaw,0]);
    add("lights",[x+Math.sin(yaw)*1.1,5.08,z+Math.cos(yaw)*1.1],[.46,.17,.75],"#c9c4aa",[0,yaw,0]);
  };
  for(const axis of ["x","z"]){
    const list=axis==="x"?X_ROADS:Z_ROADS,p=(v,y,t)=>axis==="x"?[v,y,t]:[t,y,v],s=(w,h,l)=>axis==="x"?[w,h,l]:[l,h,w];
    list.forEach((v,i)=>{
      const h=roadHalf(i),main=h>=8;
      // Split long road strips into small chunks so off-screen geometry can be culled.
      for(let a=-LIMIT;a<LIMIT;a+=44){const b=Math.min(LIMIT,a+44),mid=(a+b)/2;add("roads",p(v,axis==="x"?-.045:-.025,mid),s(h*2,.075,b-a),main?"#a5aab0":"#b8b9b6");}
      for(const [a,b] of streetSegments(axis)){
        const mid=(a+b)/2,len=b-a;
        for(const side of [-1,1]){
          add("paving",p(v+side*(h+1.24),.075,mid),s(2.48,.2,len),"#e0d7c8");
          add("boxes",p(v+side*(h+.04),.095,mid),s(.16,.23,len),"#b6ad99");
          add("markings",p(v+side*(h-.46),.025,mid),s(.12,.017,len),"#d4cbb0");
          for(let t=a+5;t<b-4;t+=18){const loc=p(v+side*(h+1.65),0,t);if((i+Math.round(t/18)+side)%3!==0)tree(loc[0],loc[2],Math.abs(i*17+Math.round(t)));if(main||side===1){const q=p(v+side*(h+.7),0,t+3);lamp(q[0],q[2],axis==="x"?(side>0?-Math.PI/2:Math.PI/2):(side>0?Math.PI:0));}}
        }
        for(let t=a+2;t<b-1.8;t+=7.7){
          add("markings",p(v,.032,t),s(main?.16:.13,.017,Math.min(3.15,b-t)),"#e3dec9");
          if(main)for(const side of [-1,1])add("markings",p(v+side*3.8,.036,t),s(.09,.017,Math.min(3,b-t)),"#d1d0c1");
        }
      }
    });
  }
  X_ROADS.forEach((x,xi)=>Z_ROADS.forEach((z,zi)=>{
    const hx=roadHalf(xi),hz=roadHalf(zi);
    for(const sign of [-1,1]){
      for(let t=-hx+1.3;t<hx-1;t+=1.5)add("markings",[x+t,.039,z+sign*(hz-.9)],[.63,.02,1.35],"#e3ded0");
      for(let t=-hz+1.3;t<hz-1;t+=1.5)add("markings",[x+sign*(hx-.9),.041,z+t],[1.35,.02,.63],"#e3ded0");
      add("paving",[x+sign*(hx+1.25),.07,z+sign*(hz+1.25)],[2.45,.2,2.45],"#e0d7c4");
    }
    if(hx>=8||hz>=8)for(const sign of [-1,1]){
      const px=x+sign*(hx+1.02),pz=z+sign*(hz+1.02);
      add("boxes",[px,1.9,pz],[.12,3.8,.12],"#505957");
      add("boxes",[px,3.55,pz],[.39,.98,.39],"#283336");
      add("boxes",[px,3.79,pz-.22],[.23,.2,.055],"#8d2e32");
      add("boxes",[px,3.28,pz-.22],[.23,.2,.055],"#70b588");
    }
  }));
  for(let xi=0;xi<X_ROADS.length-1;xi++)for(let zi=0;zi<Z_ROADS.length-1;zi++){
    const x0=X_ROADS[xi]+roadHalf(xi)+2.65,x1=X_ROADS[xi+1]-roadHalf(xi+1)-2.65,z0=Z_ROADS[zi]+roadHalf(zi)+2.65,z1=Z_ROADS[zi+1]-roadHalf(zi+1)-2.65;
    const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0,seed=xi*997+zi*79,rand=rng(seed+572),n=(xi*13+zi*7)%13;
    const park=n===0||n===7,market=n%3===0||Math.hypot(x,z)<105,modern=n===4||n===8,industrial=Math.abs(x)>290&&z>100;
    add(park?"ground":"paving",[x,.025,z],[w,.13,d],park?"#92ad73":"#cfc3aa");
    if(park){
      add("paving",[x,.12,z],[w-1,.11,2.5],"#e3d4ba");add("paving",[x,.13,z],[2.5,.11,d-1],"#e1d6c1");
      const fountain=n===7; if(fountain){add("boxes",[x,.33,z],[4.5,.55,4.5],"#a5a89e");add("boxes",[x,.65,z],[3.9,.14,3.9],"#81b8ba");add("trunks",[x,1.2,z],[.3,1.2,.3],"#aba89a");}
      for(const sx of [-1,1])for(const sz of [-1,1]){tree(x+sx*w*.29,z+sz*d*.27,seed+sx+sz+14);tree(x+sx*w*.34,z+sz*d*.12,seed+44);add("boxes",[x+sx*4,.5,z+sz*4],[2.5,.15,.56],"#866744");add("boxes",[x+sx*4,.83,z+sz*4.22],[2.5,.53,.1],"#866744");}
      continue;
    }
    const buildings=industrial?2:4;
    for(let i=0;i<buildings;i++){
      const sx=i%2===0?-1:1,sz=i<2?-1:1;
      const bx=x+sx*w*.25,bz=industrial?z:z+sz*d*.25;
      const {width:bw,depth:bd}=classicBuildingSize(xi,zi,i,w,d,industrial);
      const floors=industrial?2:market?2+Math.floor(rand()*3):modern?5+Math.floor(rand()*5):3+Math.floor(rand()*3);
      const floorH=2.68,h=floors*floorH+(.3+rand()*.35),tone=palettes[modern?2:industrial?3:market?0:1][Math.floor(rand()*4)];
      add("contact",[bx+.45,.119,bz-.48],[bw+1.0,.012,bd+.95],"#33362e");
      add("boxes",[bx,h/2,bz],[bw,h,bd],tone);
      add("boxes",[bx,.23,bz],[bw+.28,.46,bd+.28],"#948979");
      add("boxes",[bx,h+.15,bz],[bw+.6,.3,bd+.6],modern?"#b5b7ae":"#ded5c3");
      // Parapet and rooftop tanks; varying skylines instead of uniform cubes.
      for(const v of [-1,1]){
        add("boxes",[bx+v*bw/2,h+.49,bz],[.22,.68,bd+.4],tone);
        add("boxes",[bx,h+.49,bz+v*bd/2],[bw+.4,.68,.22],tone);
      }
      add("boxes",[bx+bw*.18,h+1.05,bz-bd*.19],[2.7,1.7,2.6],"#a6a39a");
      add("trunks",[bx-bw*.23,h+1,bz+bd*.2],[.84,1.6,.84],"#4d5757");
      const faceZ=bz+sz*(bd/2+.035),faceX=bx+sx*(bw/2+.035);
      for(const [axis,length,face,side] of [["z",bw,faceZ,sz],["x",bd,faceX,sx]]){
        const ext=(t,y,off=0)=>axis==="z"?[bx+t,y,face+side*off]:[face+side*off,y,bz+t],dim=(a,b,c)=>axis==="z"?[a,b,c]:[c,b,a];
        const columns=Math.max(2,Math.floor(length/2.9)),spacing=length/(columns+1),ww=Math.min(1.8,spacing*.72);
        for(let f=1;f<floors;f++){
          const fy=f*floorH+1.42;
          add("boxes",ext(0,f*floorH,.06),dim(length+.16,.15,.16),"#e2d9c7");
          for(let j=0;j<columns;j++){
            const t=-length/2+(j+1)*spacing;
            add("boxes",ext(t,fy,.025),dim(ww+.18,1.64,.15),"#878579");
            add("glass",ext(t,fy,.12),dim(ww,1.45,.045),modern?"#7495a0":rand()>.3?"#52666b":"#83918e");
            add("boxes",ext(t,fy,.156),dim(.065,1.48,.045),"#d2c7b0");
            add("boxes",ext(t,fy-.82,.18),dim(ww+.24,.09,.24),"#d7cbb7");
            if(!modern&&j%2===0&&f%2===1){
              add("boxes",ext(t,fy-.94,.49),dim(ww+.39,.17,.96),"#b0a38d");
              add("boxes",ext(t,fy-.51,.94),dim(ww+.39,.65,.065),"#777d76");
            }
          }
        }
        if(market){
          for(let j=0;j<columns;j++){const t=-length/2+(j+1)*spacing;add("glass",ext(t,1.35,.10),dim(spacing*.82,2.2,.07),"#5b716d");add("boxes",ext(t+spacing*.42,1.36,.12),dim(.14,2.3,.15),"#958a76");}
          const stripe=["#a23837","#096e72","#d28525","#35598a"][seed%4];
          for(let q=0;q<columns*3;q++){
            const width=length*.92/(columns*3),t=-length*.46+(q+.5)*width;
            add("boxes",ext(t,2.66,.69),dim(width+.015,.13,1.5),q%2?stripe:"#f1e0b8",[axis==="z"?-.08:0,0,axis==="x"?.08:0]);
            add("boxes",ext(t,2.52,1.42),dim(width,.23,.075),q%2?stripe:"#ead3a9");
          }
          for(let q=0;q<Math.min(columns,4);q++){
            let t=-length*.34+q*length*.21;
            add("boxes",ext(t,.53,.52),dim(.74,1.03,.64),"#82734d");
            add("boxes",ext(t,1.1,.55),dim(.8,.12,.7),"#d3a46b");
            for(let f=0;f<3;f++)add("leaves",ext(t-.22+f*.22,1.24,.56),[.13,.13,.13],["#e58c29","#8cb843","#e8c64e"][f]);
          }
          sign(ext(0,3.25,.19),Math.min(length*.83,6.8),1.08,axis==="z"?(side===1?0:Math.PI):(side===1?Math.PI/2:-Math.PI/2),(seed+i+(axis==="x"?3:0))%16);
        }else{
          add("boxes",ext(0,1.25,.09),dim(2.0,2.5,.16),"#635e51");
          for(const side2 of [-1,1])add("glass",ext(side2*length*.28,1.42,.10),dim(Math.min(2.4,length*.25),1.62,.12),"#586e75");
        }
      }
      if(market&&i%2===0){
        const ax=bx+sx*(bw/2+1.05),az=bz+sz*(bd/2+.95);
        add("boxes",[ax,.64,az],[1.4,1.25,1.05],"#866b42");
        add("boxes",[ax,1.35,az],[1.65,.13,1.25],"#d6a557");
        add("cones",[ax,2.45,az],[1.3,.6,1.3],"#b9704e");
        for(const u of [-.58,.58])add("trunks",[ax+u,1.7,az-.44],[.035,.75,.035],"#675640");
        add("boxes",[ax,2.16,az-.47],[1.55,.34,.06],"#bf563f");
        sign([ax,2.16,az-.51],1.44,.29,Math.PI,0);
        for(let k=0;k<3;k++)add("boxes",[ax-.46+k*.43,1.46,az],[.16,.24,.16],k===1?"#b2babb":"#ead3a4");
        for(const u of [-.62,.62])add("trunks",[ax+u,.17,az+.45],[.21,.27,.21],"#354342");
        add("trunks",[ax,1.75,az],[.04,1.4,.04],"#80725b");
      }
    }
  }
  return [...chunks.values()];
}
function Chunk({chunk,source,playerId,quality,materials,signMap,night}){
  const root=useRef();
  useFrame(()=>{if(!root.current)return;const r=source.current?.riders.find(p=>p.id===playerId)||source.current?.riders[0];const range=quality==="low"?116:quality==="medium"?148:202;root.current.visible=!r||Math.abs(r.x-chunk.x)<range&&Math.abs(r.z-chunk.z)<range;});
  const reduced=useMemo(()=>quality==="low"?chunk.boxes.filter(e=>e.s[0]*e.s[1]*e.s[2]>.011):chunk.boxes,[chunk,quality]);
  return <group ref={root}>
    {keys.filter(k=>k!=="signs"&&chunk[k].length).map(k=><Batch key={k} entries={k==="boxes"?reduced:chunk[k]} geometry={baseGeometries[k==="trunks"?"trunk":k==="leaves"?"leaves":k==="cones"?"cone":"box"]} material={materials[k]} shadow={quality==="high"&&(k==="boxes"||k==="leaves")} receive={k!=="markings"&&k!=="contact"}/>)}
    {night&&<StreetPools lights={chunk.lights} material={materials.pools}/>}<SignBatch entries={chunk.signs} map={signMap}/>
  </group>;
}
export default function City({quality,night,source,playerId}){
  const chunks=useMemo(makeCity,[]);
  const [visibleChunks,setVisibleChunks]=useState(()=>chunks.filter(c=>Math.abs(c.x)<210&&Math.abs(c.z)<210));
  const chunkKey=useRef("");
  useFrame(()=>{
    const r=source.current?.riders.find(p=>p.id===playerId)||source.current?.riders[0];if(!r)return;
    const range=quality==="low"?170:quality==="medium"?202:255;
    const key=quality+":"+Math.floor(r.x/26)+":"+Math.floor(r.z/26);
    if(key!==chunkKey.current){chunkKey.current=key;setVisibleChunks(chunks.filter(c=>Math.abs(c.x-r.x)<range&&Math.abs(c.z-r.z)<range));}
  });
  const {materials,signMap,textures}=useMemo(()=>{
    const a=texture("asphalt"),p=texture("paver"),g=texture("grass"),signMap=signTexture(),glow=streetGlowTexture();
    const standard=(roughness=.82,metalness=0)=>new THREE.MeshStandardMaterial({color:"#ffffff",roughness,metalness});
    return {signMap,textures:[a,p,g,signMap,glow],materials:{roads:surfaceMaterial(a,.19),paving:surfaceMaterial(p,.31),ground:surfaceMaterial(g,.2),contact:new THREE.MeshBasicMaterial({color:"#ffffff",transparent:true,opacity:.11,depthWrite:false}),boxes:standard(.84),glass:standard(.22,.38),markings:standard(.91),trunks:standard(.95),leaves:standard(.91),cones:standard(.78),lights:new THREE.MeshBasicMaterial({color:night?"#fff2b9":"#bcb6a5",toneMapped:!night}),pools:new THREE.MeshBasicMaterial({map:glow,transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending})}};
  },[]);
  useEffect(()=>()=>{textures.forEach(t=>t.dispose());Object.values(materials).forEach(m=>m.dispose());},[materials,textures]);
  return <>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.11,0]} receiveShadow><planeGeometry args={[LIMIT*2+700,LIMIT*2+700]}/><meshStandardMaterial color={night?"#485a4c":"#8d9c77"}/></mesh>
    {visibleChunks.map(chunk=><Chunk key={chunk.id} chunk={chunk} source={source} playerId={playerId} quality={quality} materials={materials} signMap={signMap} night={night}/>)}
  </>;
}

export {Batch,SignBatch,StreetPools,streetGlowTexture,texture,surfaceMaterial,signTexture,baseGeometries};
