import test from "node:test";
import assert from "node:assert/strict";
import {BIKES,buyBike,ownsBike} from "../src/shared/bikes.js";
import {createGame,snapshot,stepGame,TOP_SPEED,BOOST_TOP_SPEED} from "../src/shared/simulation.js";
test("garage has exactly three free and eight paid models; ownership is separate from skins",()=>{
 assert.equal(BIKES.filter(b=>b.cost===0).length,3);
 assert.equal(BIKES.filter(b=>b.cost>0).length,8);
 const w={cash:450,bikes:[],unlocked:["neon"]};
 assert.ok(ownsBike(w,"trail150"));assert.ok(!ownsBike(w,"roadster200"));
 const x=buyBike(w,"roadster200");assert.ok(x.ok);assert.equal(x.wallet.cash,0);assert.ok(ownsBike(x.wallet,"roadster200"));
 assert.deepEqual(x.wallet.unlocked,["neon"]);assert.equal(buyBike(x.wallet,"roadster200").wallet.cash,0);assert.ok(!buyBike(x.wallet,"thunder900").ok);
});
test("selected bike appears in shared race snapshot and invalid IDs fall back",()=>{
 const g=createGame({mode:"free",traffic:false,bots:0},[{id:"p",name:"Player",bike:"sport350"},{id:"q",name:"Other",bike:"invalid"}]);
 assert.equal(snapshot(g).riders[0].bike,"sport350");assert.equal(snapshot(g).riders[1].bike,"classic70");
});
test("hold boost drains charge continuously; release stops instantly and power-up does not auto boost",()=>{
 const g=createGame({mode:"free",traffic:false,bots:0},[{id:"p",name:"Player"}]),r=g.riders[0];
 Object.assign(r,{x:0,z:340,yaw:0,speed:TOP_SPEED});
 stepGame(g,{p:{forward:true,boost:true}});
 assert.ok(r.boost>g.elapsed);assert.ok(r.charge<50&&r.charge>49);
 stepGame(g,{p:{forward:true}});
 assert.equal(r.boost,0);assert.ok(r.speed>TOP_SPEED);
 g.items=[{id:"power",x:r.x,z:r.z,type:"boost",next:0}];stepGame(g,{});
 assert.equal(r.charge,100);assert.equal(r.boost,0);
 r.charge=.01;stepGame(g,{p:{forward:true,boost:true}});assert.equal(r.charge,0);stepGame(g,{p:{forward:true,boost:true}});assert.equal(r.boost,0);
});
