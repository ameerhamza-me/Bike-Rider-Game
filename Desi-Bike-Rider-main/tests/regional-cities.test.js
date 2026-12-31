import test from "node:test";
import assert from "node:assert/strict";
import {CITIES,getCity,toWorld,toLogical,isRoad,findRoadPath,distance,signalState,signalAhead,hasSignal,streetHalf,worldYaw} from "../src/shared/cityMap.js";
import {createGame,stepGame,routesFor,snapshot,TOP_SPEED} from "../src/shared/simulation.js";
const profile={id:"test",name:"Ali"};
const regions=CITIES.filter(c=>c.id!=="classic");
const length=p=>p.slice(1).reduce((sum,x,i)=>sum+distance(x,p[i]),0);
test("three different regional cities have curved legal 6–8 km delivery routes",()=>{
 for(const c of regions){
  assert.equal(c.x.length+c.z.length,42);
  assert.ok(c.limit>1650);
  const p=toWorld(c,0,450),back=toLogical(c,p.x,p.z);assert.ok(Math.abs(p.x)>5);assert.ok(Math.hypot(back.x,back.z-450)<.005);
  for(const route of routesFor(c.id)){
   const g=createGame({city:c.id,route:route.id,traffic:false,bots:0},[profile]);
   const paths=[findRoadPath(g.riders[0],route.pickup,c.id),findRoadPath(route.pickup,route.drop,c.id)];
   const total=paths.reduce((a,p)=>a+length(p),0);assert.ok(total>6000&&total<8000,c.id+" "+total);
   for(const path of paths)for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];for(let j=0;j<=8;j++)assert.ok(isRoad(a.x+(b.x-a.x)*j/8,a.z+(b.z-a.z)*j/8,c.id),JSON.stringify({c:c.id,a,b,j}));
   }
  }
 }
});
test("all 18 long delivery routes are completable by a bot in a traffic-free simulation",()=>{
 for(const c of regions)for(const route of routesFor(c.id)){
   const g=createGame({city:c.id,route:route.id,traffic:false,bots:1},[profile]);
   for(let k=0;k<30*(route.time+5)&&!g.ended;k++)stepGame(g,{});
   assert.equal(g.winner,"bot-0",route.id);
 }
});
test("regional traffic follows curved roads, has working signal phases, and filtered online snapshots",()=>{
 for(const c of regions){
  const g=createGame({city:c.id,mode:"free",traffic:true,bots:0},[profile]);
  assert.equal(g.traffic.length,824);
  const initial=g.traffic.map(v=>({...v}));
  for(let k=0;k<90;k++)stepGame(g,{});
  assert.ok(g.traffic.every(v=>isRoad(v.x,v.z,c.id)));
  assert.ok(g.traffic.some((v,i)=>distance(v,initial[i])>12));
  assert.ok(g.traffic.some(v=>v.speed<1.5));
  const state=snapshot(g,profile.id);assert.equal(state.trafficTotal,824);assert.ok(state.traffic.length<824&&state.traffic.length>0);
  assert.ok(hasSignal(c,10,10));
  const x=c.x[10],z=c.z[10]+streetHalf(c,"z",10)+22,p=toWorld(c,x,z),yaw=worldYaw(c,x,z,0,-1);
  const phases=new Set(Array.from({length:34},(_,t)=>signalAhead(c,p.x,p.z,yaw,t,80)?.state));
  assert.ok(phases.has("red")&&phases.has("green")&&phases.has("amber"));
 }
});
test("regional race countdown prevents premature movement; parcel chase pickup remains reachable",()=>{
 const g=createGame({city:"lahore",traffic:false,bots:0},[profile]),r=g.riders[0],p={...r};
 for(let i=0;i<60;i++)stepGame(g,{test:{forward:true}});
 assert.ok(distance(r,p)<.001);
 for(let i=0;i<150;i++)stepGame(g,{test:{forward:true}});
 assert.ok(r.speed>10&&r.speed<=TOP_SPEED);
 const h=createGame({city:"karachi",mode:"hold",traffic:false,bots:0},[profile]);assert.ok(distance(h.riders[0],h.parcel)<220);
});
