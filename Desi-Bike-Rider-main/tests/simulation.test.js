import test from "node:test";
import assert from "node:assert/strict";
import {createGame,stepGame,TOP_SPEED,BOOST_TOP_SPEED,isRoad,EMPTY_INPUT,snapshot,distance} from "../src/shared/simulation.js";
const player={id:"p",name:"Test",color:"#fcaf46"};
test("road grid allows intersections and rejects blocks",()=>{assert.equal(isRoad(52,33),true);assert.equal(isRoad(27,29),false);assert.equal(isRoad(441,0),false)});
test("speed reaches 125 km/h; releasing throttle coasts gradually",()=>{
 const g=createGame({mode:"free",traffic:false,bots:0},[player]);let r=g.riders[0];
 r.z=90;
 for(let i=0;i<150;i++)stepGame(g,{p:{forward:true}},1/30);
 assert.equal(r.speed,TOP_SPEED);stepGame(g,{},1/30);assert.ok(r.speed>TOP_SPEED-.2);
 for(let i=0;i<30;i++)stepGame(g,{},1/30);
 assert.ok(r.speed>TOP_SPEED-3.5&&r.speed<TOP_SPEED-3);
});
test("drive on cross street",()=>{
 const g=createGame({mode:"free",traffic:false},[player]);let r=g.riders[0];r.x=0;r.z=0;r.yaw=-Math.PI/2;
 for(let i=0;i<90;i++)stepGame(g,{p:{forward:true}},1/30);
 assert.ok(r.x>25&&Math.abs(r.z)<.1);
});
test("parcel pickup then delivery",()=>{
 const g=createGame({mode:"race",traffic:false,bots:0},[player]);let r=g.riders[0];
 g.elapsed=5.1;r.recoverUntil=0;Object.assign(r,g.route.pickup);stepGame(g,{},1/30);assert.equal(g.parcel.holder,"p");
 Object.assign(r,g.route.drop);stepGame(g,{},1/30);assert.equal(g.winner,"p");assert.equal(g.ended,true);
});
test("hold timer selects winner",()=>{
 const g=createGame({mode:"hold",traffic:false,bots:0},[player]);let r=g.riders[0];g.elapsed=5.1;r.recoverUntil=0;Object.assign(r,g.parcel);
 stepGame(g,{},1/30);g.timeLeft=.001;stepGame(g,{},1/30);assert.equal(g.winner,"p");
});
test("collision event triggers once per sustained contact",()=>{
 const g=createGame({mode:"race",traffic:false,bots:0},[player,{id:"q",name:"Q"}]);const [p,q]=g.riders;
 g.elapsed=7.1;p.recoverUntil=q.recoverUntil=0;p.x=q.x=0;p.z=q.z=0;stepGame(g,{},1/30);stepGame(g,{},1/30);
 assert.equal(g.events.filter(e=>e.type==="crash"&&e.rider==="p").length,1);
 q.z=20;stepGame(g,{},1/30);q.z=0;stepGame(g,{},1/30);
 assert.equal(g.events.filter(e=>e.type==="crash"&&e.rider==="p").length,2);
});
test("bots move on roads, traffic moves and snapshot serializes",()=>{
 const g=createGame({mode:"race",traffic:true,bots:3},[player]);const r=g.riders[1],before={...r};const traffic={...g.traffic[0]};
 for(let i=0;i<150;i++)stepGame(g,{},1/30);
 assert.ok(distance(r,before)>2);assert.equal(isRoad(r.x,r.z),true);assert.ok(distance(g.traffic[0],traffic)>5);
 assert.equal(JSON.parse(JSON.stringify(snapshot(g))).riders.length,4);
});

test("boost reaches 175 km/h and then smoothly returns to 125 km/h",()=>{
 const g=createGame({mode:"free",traffic:false,bots:0},[player]),r=g.riders[0];
 Object.assign(r,{x:0,z:390,yaw:0});
 for(let i=0;i<150;i++)stepGame(g,{p:{forward:true}});
 assert.equal(r.speed,TOP_SPEED);
 let peak=0;
 for(let i=0;i<100;i++){stepGame(g,{p:{forward:true,boost:true}});peak=Math.max(peak,r.speed);}
 assert.equal(peak,BOOST_TOP_SPEED);assert.ok(Math.abs(peak*3.6-175)<1e-9);
 stepGame(g,{p:{forward:true}});assert.equal(r.boost,0);
 assert.ok(r.speed>BOOST_TOP_SPEED-.2&&r.speed<BOOST_TOP_SPEED);
 const previous=r.speed;
 stepGame(g,{p:{forward:true}});
 assert.ok(r.speed<previous&&previous-r.speed<.2);
 for(let i=0;i<150;i++)stepGame(g,{p:{forward:true}});
 assert.equal(r.speed,TOP_SPEED);
});
test("steering still responds in the correct direction at 175 km/h",()=>{
 for(const side of ["left","right"]){
  const g=createGame({mode:"free",traffic:false,bots:0},[player]),r=g.riders[0];
  Object.assign(r,{x:0,z:50,yaw:0,speed:BOOST_TOP_SPEED,boost:10});
  stepGame(g,{p:{forward:true,boost:true,[side]:true}});
  assert.ok(side==="left"?r.yaw>0:r.yaw<0);
 }
});
