import React,{useMemo,useState,useRef} from "react";
import {Canvas} from "@react-three/fiber";
import {OrbitControls} from "@react-three/drei";
import RiderBike from "./RiderBike.jsx";
import {BIKES,getBike,ownsBike} from "../shared/bikes.js";

function BikePreview({model,color}){
 const source=useMemo(()=>({current:{elapsed:0,riders:[{id:"showcase",x:0,z:0,yaw:0,speed:0}]}}),[]);
 return <div className="bike-showcase" aria-label={"3D preview of "+model.name}>
  <Canvas frameloop="demand" dpr={1} camera={{position:[4.0,2.25,-2.8],fov:38,near:.1,far:30}} gl={{antialias:true,alpha:true}} fallback={<div className="bike-fallback">{model.name} · {model.detail}</div>}>
   <ambientLight intensity={1.5}/><directionalLight position={[3,6,-3]} intensity={2.4}/><directionalLight position={[-4,2,3]} color="#92baff" intensity={1.2}/>
   <OrbitControls target={[0,.82,0]} enablePan={false} minDistance={3.6} maxDistance={8} maxPolarAngle={Math.PI*.48} minPolarAngle={Math.PI*.13}/>
   <RiderBike key={model.id} id="showcase" playerId="showcase" own displayOnly bikeId={model.id} color={color} source={source}/>
  </Canvas><span>Drag to rotate · pinch to zoom</span>
 </div>;
}
function Stat({label,value,percent}){
 return <div className="bike-stat"><div><small>{label}</small><strong>{value}</strong></div><i><em style={{width:Math.min(100,percent)+"%"}}/></i></div>;
}
export default function BikeGarage({wallet,selected,color,onSelect,onClose,busy,signedIn}){
 const [preview,setPreview]=useState(selected),modalRef=useRef();
 const inspect=id=>{setPreview(id);modalRef.current?.scrollTo({top:0,behavior:"instant"});};
 const model=getBike(preview),owned=ownsBike(wallet,model.id),active=selected===model.id,affordable=wallet.cash>=model.cost;
 return <div className="modal-backdrop"><section ref={modalRef} className="modal garage-modal" aria-label="Bike garage">
  <div className="modal-title"><h2>Bike garage</h2><button className="icon-btn" aria-label="Close garage" onClick={onClose}>×</button></div>
  <div className="garage-balance"><strong>{wallet.cash} cash</strong><small>{BIKES.filter(b=>ownsBike(wallet,b.id)).length}/11 owned · {signedIn?"Cloud wallet":"Guest wallet"}</small></div>
  <div className="garage-feature">
   <BikePreview model={model} color={color}/>
   <div className="garage-spec">
    <small className="garage-type">{model.type}</small><h3>{model.name}</h3><p>{model.detail}</p>
    <div className="bike-stats">
     <Stat label="Top speed" value={model.top+" km/h"} percent={model.top/180*100}/>
     <Stat label="Turbo speed" value={model.boost+" km/h"} percent={model.boost/240*100}/>
     <Stat label="Acceleration" value={Math.round(model.accel*100)+"%"} percent={model.accel/1.4*100}/>
     <Stat label="Tyre grip" value={Math.round(model.grip*100)+"%"} percent={model.grip/1.36*100}/>
     <Stat label="Braking" value={Math.round(model.brake*100)+"%"} percent={model.brake/1.34*100}/>
     <Stat label="Handling" value={Math.round(model.handling*100)+"%"} percent={model.handling/1.22*100}/>
    </div>
    <button className="primary" disabled={busy||active||(!owned&&!affordable)} onClick={()=>onSelect(model)}>{busy?"Saving…":active?"Currently equipped":owned?"Equip bike":affordable?"Buy & equip · "+model.cost+" cash":"Need "+(model.cost-wallet.cash)+" more cash"}</button>
   </div>
  </div>
  <div className="garage-grid">{BIKES.map(b=>{
   const unlocked=ownsBike(wallet,b.id),current=selected===b.id;
   return <button className={"garage-bike "+(preview===b.id?"selected":"")} key={b.id} onClick={()=>inspect(b.id)} aria-pressed={preview===b.id}>
    <div className="garage-card-top"><i style={{background:b.paint}}/><small>{current?"EQUIPPED":unlocked?"OWNED":b.cost+" CASH"}</small></div>
    <strong>{b.name}</strong><span>{b.type}</span><b>{b.top} / {b.boost} km/h</b>
   </button>;
  })}</div>
  <p className="muted">All purchases use earned in-game cash. Upgrades work in Solo, Friends and public Free Ride. Public competitive races use equal performance (125/175 km/h) for fair racing. Bike appearance remains selected in every mode.</p>
  <button className="secondary" onClick={onClose}>Back to setup</button>
 </section></div>;
}
