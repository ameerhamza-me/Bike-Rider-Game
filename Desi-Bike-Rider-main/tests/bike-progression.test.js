import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isRoad} from "../src/shared/cityMap.js";
import {createGame,stepGame,snapshot} from "../src/shared/simulation.js";
import {BIKES,getBike,bikePerformance,ownsBike,buyBike} from "../src/shared/bikes.js";
const game=id=>{
 const g=createGame({city:"classic",mode:"free",traffic:false,bots:0},[{id:"p",name:"Test",bike:id}]);
 g.hazards=[];g.items=[];Object.assign(g.riders[0],{x:0,z:340,yaw:0,recoverUntil:0});return g;
};
test("every model has a unique body and engine; paid prices unlock progressively better stats",()=>{
 assert.equal(new Set(BIKES.map(b=>b.body)).size,11);
 assert.equal(new Set(BIKES.map(b=>b.engine)).size,11);
 assert.equal(BIKES.filter(b=>b.cost===0).length,3);
 assert.equal(BIKES.filter(b=>b.cost>0).length,8);
 for(let i=3;i<BIKES.length;i++){
  const p=BIKES[i-1],b=BIKES[i];
  for(const stat of ["cost","top","boost","accel","grip","brake","handling"])assert.ok(b[stat]>p[stat],b.name+" "+stat);
 }
 assert.equal(getBike("cafe160").body,"commuter70");
 assert.equal(getBike("roadster200").body,"commuter125");
});
test("every equipped model actually reaches its own normal and boost cap, releases B immediately and coasts",()=>{
 for(const b of BIKES){
  const g=game(b.id),r=g.riders[0];
  for(let i=0;i<180;i++)stepGame(g,{p:{forward:true}},1/30);
  assert.ok(Math.abs(r.speed*3.6-b.top)<1e-6,b.name+" normal "+r.speed*3.6);
  r.charge=100;
  for(let i=0;i<90;i++)stepGame(g,{p:{forward:true,boost:true}},1/30);
  assert.ok(Math.abs(r.speed*3.6-b.boost)<1e-6,b.name+" boost "+r.speed*3.6);
  assert.ok(r.charge<100&&r.charge>0);
  stepGame(g,{p:{forward:true}},1/30);
  assert.equal(r.boost,0);assert.ok(r.speed*3.6>b.top);assert.ok(r.speed*3.6<b.boost);
  assert.equal(snapshot(g).riders[0].bike,b.id);
 }
});
test("more expensive bikes accelerate and brake faster, drift with less speed loss, and steer more responsively",()=>{
 const a=game("classic70"),b=game("thunder900"),r=a.riders[0],q=b.riders[0];
 for(let n=0;n<30;n++){stepGame(a,{p:{forward:true}});stepGame(b,{p:{forward:true}});}
 assert.ok(q.speed>r.speed);
 r.speed=q.speed=15;
 stepGame(a,{p:{reverse:true}});stepGame(b,{p:{reverse:true}});
 assert.ok(q.speed<r.speed);
 r.speed=q.speed=15;r.x=q.x=0;r.z=q.z=0;r.yaw=q.yaw=0;
 for(let n=0;n<6;n++){stepGame(a,{p:{left:true,drift:true}});stepGame(b,{p:{left:true,drift:true}});}
 assert.ok(q.speed>r.speed);assert.ok(q.yaw>r.yaw);
});
test("public competitive equalization uses starter performance, keeps bought visual model; unlocked items persist by stable ID",()=>{
 const g=game("thunder900");g.equalBikes=true;
 for(let i=0;i<180;i++)stepGame(g,{p:{forward:true}});
 assert.equal(g.riders[0].speed,125/3.6);
 assert.equal(snapshot(g).equalBikes,true);assert.equal(snapshot(g).riders[0].bike,"thunder900");
 assert.equal(bikePerformance("thunder900",true).boost,175);
 const result=buyBike({cash:450,bikes:[]},"roadster200");
 assert.ok(result.ok);const wallet=JSON.parse(JSON.stringify(result.wallet));
 assert.ok(ownsBike(wallet,"roadster200"));assert.equal(wallet.cash,0);
 assert.deepEqual(buyBike(wallet,"roadster200").wallet,wallet);
});

test("new model registry retains the exact existing Supabase catalog IDs and prices",()=>{
 const sql=readFileSync(new URL("../SUPABASE-SETUP-REFERENCE.sql",import.meta.url),"utf8");
 const registry=sql.split("insert into public.dr_bikes(id,name,cost) values")[1].split(";")[0];
 const prices=Object.fromEntries([...registry.matchAll(/\('([^']+)','[^']+',([0-9]+)\)/g)].map(m=>[m[1],Number(m[2])]));
 assert.equal(Object.keys(prices).length,BIKES.length);
 for(const bike of BIKES)assert.equal(prices[bike.id],bike.cost);
});
test("superbike boost still uses the soft curb guide instead of falling at a road corner",()=>{
 const g=game("thunder900"),r=g.riders[0];g.elapsed=7;
 Object.assign(r,{x:8.45,z:8.45,yaw:-3*Math.PI/4,speed:200/3.6,charge:100});
 for(let i=0;i<12;i++){stepGame(g,{p:{forward:true,boost:true,left:true}});assert.ok(!r.crash);assert.ok(isRoad(r.x,r.z));}
 assert.ok(!g.events.some(e=>e.type==="crash"));
});
