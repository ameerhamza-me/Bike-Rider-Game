import test from "node:test";
import assert from "node:assert/strict";
import {createGame,stepGame,snapshot,resetRider,TOP_SPEED,SKINS} from "../src/shared/simulation.js";
import {distance,isRoad,findRoadPath,getCity} from "../src/shared/cityMap.js";
const p={id:"p",name:"Ali"},q={id:"q",name:"Raja"};
test("three-second countdown freezes bikes and timer; ten bikes start at safe spacing in every city",()=>{
 for(const city of ["classic","lahore","karachi","islamabad"]){
  const g=createGame({city,mode:"race",traffic:true,bots:0},Array.from({length:10},(_,i)=>({id:"p"+i,name:"Rider "+i})));
  const initial=g.riders.map(r=>({...r})),time=g.timeLeft;
  for(let i=0;i<g.riders.length;i++)for(let j=i+1;j<g.riders.length;j++)assert.ok(distance(g.riders[i],g.riders[j])>=4.5);
  const controls=Object.fromEntries(g.riders.map(r=>[r.id,{forward:true}]));
  for(let i=0;i<89;i++)stepGame(g,controls);
  assert.equal(g.timeLeft,time);assert.ok(g.riders.every((r,i)=>distance(r,initial[i])<.001));
  for(let i=0;i<90;i++)stepGame(g,controls);
  assert.ok(g.riders.every(r=>!r.crash));assert.ok(g.riders.every(r=>isRoad(r.x,r.z,city)));
  assert.ok(!g.events.some(e=>e.type==="crash"));
 }
});
test("16 km/h contact only slows; hard impact credits recovery time; reset points along road",()=>{
 const g=createGame({mode:"free",traffic:false},[p,q]),[r,other]=g.riders;
 Object.assign(r,{x:0,z:0,speed:16/3.6,yaw:0});Object.assign(other,{x:0,z:-1.0,speed:0});
 stepGame(g,{});assert.equal(r.crash,null);assert.ok(r.speed<16/3.6);
 const h=createGame({mode:"race",traffic:false,bots:0},[p]),a=h.riders[0];h.elapsed=7;
 Object.assign(a,{x:7.7,z:23,yaw:-Math.PI/2,speed:22,recoverUntil:0});
 for(let n=0;n<20&&!a.crash;n++)stepGame(h,{p:{forward:true}});
 assert.ok(a.crash,"hard wall impact");const timer=snapshot(h,"p").timeLeft,fall=h.elapsed;
 while(a.crash&&h.elapsed-fall<3)stepGame(h,{});
 assert.equal(a.crash,null);assert.ok(h.elapsed-fall<=2.5);assert.ok(Math.abs(snapshot(h,"p").timeLeft-timer)<.05);assert.ok(a.recoverUntil>=h.elapsed+1.99);
 assert.ok(isRoad(a.x-Math.sin(a.yaw)*5,a.z-Math.cos(a.yaw)*5,"classic"));
 const before=h.elapsed;for(let n=0;n<64;n++)stepGame(h,{});
 Object.assign(a,{x:9,z:25,yaw:-Math.PI/2,speed:0});stepGame(h,{p:{reset:true}});
 assert.ok(h.events.some(e=>e.type==="reset"));assert.ok(isRoad(a.x,a.z));assert.ok(h.elapsed>before);
});
test("player boost does not passively refill; pickups earn cash, time, and delivery rewards",()=>{
 const g=createGame({mode:"race",traffic:false,bots:0},[p]),r=g.riders[0];
 assert.equal(r.charge,50);for(let i=0;i<300;i++)stepGame(g,{});
 assert.equal(r.charge,50);
 const coin=g.items.find(i=>i.type==="coin");Object.assign(r,{x:coin.x,z:coin.z});stepGame(g,{});assert.equal(r.earnings,5);
 Object.assign(r,g.route.pickup);stepGame(g,{});assert.equal(r.timeCredit,10);assert.equal(r.earnings,15);assert.equal(r.charge,75);
 Object.assign(r,g.route.drop);stepGame(g,{});assert.equal(g.winner,"p");assert.equal(r.deliveries,1);assert.equal(r.earnings,75);assert.ok(SKINS.some(s=>s.cost));
});
test("complete real delivery race using only normal steering and acceleration inputs, without teleporting",()=>{
 const g=createGame({city:"classic",route:"bazaar",mode:"race",traffic:false,bots:0},[p]),r=g.riders[0];
 let path=[],goal="",idx=0;const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 for(let i=0;i<30*240&&!g.ended;i++){
   const target=g.parcel.holder?g.route.drop:g.parcel,key=g.parcel.holder?"drop":"pickup";
   if(key!==goal||!path.length){path=findRoadPath(r,target,g.options.city).slice(1);goal=key;idx=0;}
   while(idx<path.length-1&&distance(r,path[idx])<2.8)idx++;
   const next=path[idx]||target,d=distance(r,next),angle=wrap(Math.atan2(r.x-next.x,r.z-next.z)-r.yaw);
   const speed=Math.abs(r.speed),desired=Math.abs(angle)>.6?3:Math.min(20,Math.max(4,Math.sqrt(d*5)));
   stepGame(g,{p:{forward:speed<desired&&Math.abs(angle)<1.4||speed<1.8,reverse:speed>desired+1,left:angle>.055,right:angle<-.055}});
   assert.ok(isRoad(r.x,r.z));assert.ok(!r.crash);
 }
 assert.equal(g.winner,"p");assert.equal(r.deliveries,1);assert.ok(g.raceClock<60);
});
