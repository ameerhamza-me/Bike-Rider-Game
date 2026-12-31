import test from "node:test";
import assert from "node:assert/strict";
import {createGame,stepGame} from "../src/shared/simulation.js";
import {getCity,toWorld,toLogical,worldYaw,isRoad,streetHalf,buildingAt} from "../src/shared/cityMap.js";
const p={id:"p",name:"Ali"};
const game=city=>{const g=createGame({city,mode:"free",bots:0,traffic:false},[p]);g.elapsed=7;g.riders[0].recoverUntil=0;return g;};
test("fast turns against road corners preserve speed and do not create crash events in all four cities",()=>{
 for(const city of ["classic","lahore","karachi","islamabad"]){
  const c=getCity(city),i=c.x.indexOf(0),j=c.z.indexOf(0);
  for(const sign of [-1,1]){
   const g=game(city),r=g.riders[0],x=sign*(streetHalf(c,"x",i)-.65),z=streetHalf(c,"z",j)-.65;
   const yaw=worldYaw(c,x,z,sign,1);
   Object.assign(r,toWorld(c,x,z),{yaw,speed:23});
   for(let k=0;k<25;k++){
    stepGame(g,{p:{forward:true,left:sign>0,right:sign<0}});
    assert.equal(r.crash,null,city);assert.ok(isRoad(r.x,r.z,city),city);
    assert.ok(r.speed>14,"the bike keeps moving at the curb");
   }
   assert.ok(Math.abs(Math.atan2(Math.sin(r.yaw-yaw),Math.cos(r.yaw-yaw)))>.5,"bike actually turned");
   assert.ok(!g.events.some(e=>e.type==="crash"),city);
  }
 }
});
test("direct high-speed building impact still knocks rider down, but the curb itself never does",()=>{
 const g=game("classic"),r=g.riders[0];
 Object.assign(r,{x:7.7,z:23,yaw:-Math.PI/2,speed:22});
 let crossed=false;
 for(let n=0;n<60&&!r.crash;n++){
  stepGame(g,{p:{forward:true}});
  if(!isRoad(r.x,r.z)){crossed=true;assert.ok(!buildingAt(r.x,r.z));}
 }
 assert.ok(crossed,"sidewalk crossed before real impact");
 assert.ok(r.crash);
 assert.equal(g.events.find(e=>e.type==="crash")?.kind,"building");
 assert.equal(g.events.find(e=>e.type==="crash")?.major,true);
});
test("low-speed building contact remains non-falling",()=>{
 const g=game("classic"),r=g.riders[0];
 let x=9;while(x<30&&!buildingAt(x,23))x+=.05;
 assert.ok(x<30);
 Object.assign(r,{x:x-.12,z:23,yaw:-Math.PI/2,speed:16/3.6});
 stepGame(g,{});
 assert.equal(r.crash,null);
 assert.ok(g.events.some(e=>e.type==="crash"&&e.kind==="building"&&!e.major));
 assert.ok(isRoad(r.x,r.z));
});
test("curb still guides a bike safely alongside a park instead of treating it as a wall",()=>{
 const g=game("classic"),r=g.riders[0];
 // Locate a park block nearest its road and approach the empty sidewalk directly.
 const c=getCity("classic"),i=0,j=0;
 const x=c.x[i]+streetHalf(c,"x",i)-.7,z=(c.z[j]+c.z[j+1])/2;
 Object.assign(r,{x,z,yaw:-Math.PI/2,speed:23});
 for(let k=0;k<25;k++){stepGame(g,{p:{forward:true}});assert.ok(!r.crash);assert.ok(isRoad(r.x,r.z));}
 assert.ok(!g.events.some(e=>e.type==="crash"));
});
