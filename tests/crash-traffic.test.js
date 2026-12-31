import test from "node:test";
import assert from "node:assert/strict";
import {createGame,stepGame,crashStage,TOP_SPEED,ROUTES} from "../src/shared/simulation.js";
import {isRoad} from "../src/shared/cityMap.js";
const players=[{id:"p",name:"Ali"},{id:"q",name:"Bilal"}];
test("hard impact knocks rider down, slides bike, drops parcel, disables controls, then remounts",()=>{
 const g=createGame({mode:"race",traffic:false,bots:0},players),[p,q]=g.riders;
 g.elapsed=7.1;p.recoverUntil=q.recoverUntil=0;Object.assign(p,{x:0,z:0,speed:18,yaw:0});Object.assign(q,{x:0,z:-1.1,speed:0});
 g.parcel.holder=p.id;p.picked=true;
 stepGame(g,{p:{forward:true}});
 assert.ok(p.crash);assert.equal(crashStage(p,g.elapsed),"fall");assert.equal(g.parcel.holder,null);
 assert.equal(g.events.filter(e=>e.type==="crash"&&e.rider==="p").length,1);
 q.x=52;q.z=56;
 const start=g.elapsed,remaining=g.timeLeft+p.timeCredit;
 for(let i=0;i<30;i++)stepGame(g,{p:{forward:true}});
 assert.ok(p.crash);assert.equal(p.speed,0);
 for(let i=0;i<45;i++)stepGame(g,{p:{forward:true}});
 assert.equal(p.crash,null);assert.ok(g.elapsed-start<=2.5+1e-6);assert.ok(g.events.some(e=>e.type==="recover"&&e.rider==="p"));assert.ok(isRoad(p.x,p.z));assert.ok(p.recoverUntil-g.elapsed>1.9);assert.ok(Math.abs(g.timeLeft+p.timeCredit-remaining)<.05);
});
test("all six traffic types spawn, follow continuous drivable lanes, and move without teleporting",()=>{
 const g=createGame({mode:"free",traffic:true,bots:0},[players[0]]);
 assert.equal(g.traffic.length,343);assert.equal(new Set(g.traffic.map(v=>v.kind)).size,6);
 let old=g.traffic;
 for(let i=0;i<240;i++){
  stepGame(g,{});
  for(let n=0;n<g.traffic.length;n++){const v=g.traffic[n];assert.ok(isRoad(v.x,v.z),JSON.stringify(v));assert.ok(Math.hypot(v.x-old[n].x,v.z-old[n].z)<.7);}
  old=g.traffic;
 }
});
test("random deliveries select valid missions, and normal speed is 125 km/h",()=>{
 for(let i=0;i<12;i++){const g=createGame({route:"random",traffic:false,bots:0},[players[0]]);assert.ok(ROUTES.some(r=>r.id===g.route.id));}
 assert.ok(Math.abs(TOP_SPEED*3.6-125)<1e-9);
});

test("light contact and a stationary rider struck by traffic slow without a fall",()=>{
 const g=createGame({mode:"free",traffic:false,bots:0},players),[p,q]=g.riders;
 Object.assign(p,{x:0,z:0,speed:3,yaw:0});Object.assign(q,{x:0,z:-.9,speed:0});
 stepGame(g,{});
 assert.equal(p.crash,null);assert.ok(p.speed<3);assert.ok(g.events.some(e=>e.type==="crash"&&e.rider==="p"&&!e.major));
 assert.equal(q.crash,null);
});
