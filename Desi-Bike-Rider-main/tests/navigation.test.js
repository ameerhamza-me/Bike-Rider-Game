import test from "node:test";
import assert from "node:assert/strict";
import {X_ROADS,Z_ROADS,LIMIT,findRoadPath,navigationFor,isRoad,distance} from "../src/shared/cityMap.js";
import {createGame,stepGame,ROUTES} from "../src/shared/simulation.js";
const player={id:"p",name:"Test"};
const len=points=>points.slice(1).reduce((sum,p,i)=>sum+distance(p,points[i]),0);
function legal(points){
 for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],n=Math.ceil(distance(a,b)*2);
   for(let j=0;j<=n;j++){
     const f=n?j/n:0;
     assert.ok(isRoad(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f),JSON.stringify({a,b,f}));
   }
 }
}
test("30 roads, 225 connected intersections, with actual road widths",()=>{
 assert.equal(X_ROADS.length+Z_ROADS.length,30);assert.equal(X_ROADS.length*Z_ROADS.length,225);
 for(const x of X_ROADS)for(const z of Z_ROADS)assert.ok(isRoad(x,z));
 assert.ok(LIMIT>=240);assert.ok(!isRoad(25,25));
});
test("every mission route and detour traverses actual streets; no cuts through blocks",()=>{
 for(const route of ROUTES){
   const g=createGame({route:route.id,bots:0,traffic:false},[player]),r=g.riders[0];
   legal(findRoadPath(r,route.pickup));legal(findRoadPath(route.pickup,route.drop));
   for(const x of X_ROADS)for(const z of Z_ROADS){
     const p={x:x+2,z:z-3};
     legal(findRoadPath(p,route.pickup));legal(findRoadPath(p,route.drop));
   }
 }
 const path=findRoadPath({x:0,z:-31},{x:111,z:90});legal(path);assert.ok(len(path)>165);
});
test("navigation changes from pickup to delivery to chase/hold",()=>{
 const g=createGame({mode:"race",traffic:false,bots:0},[player,{id:"q",name:"Rival"}]);
 assert.equal(navigationFor(g,"p").stage,"pickup");
 g.elapsed=5.1;Object.assign(g.riders[0],g.parcel);stepGame(g,{},1/30);
 assert.equal(navigationFor(g,"p").stage,"drop");assert.equal(navigationFor(g,"q").stage,"chase");
 Object.assign(g.riders[0],g.route.drop);stepGame(g,{});
 assert.equal(navigationFor(g,"p"),null);
 const h=createGame({mode:"hold",traffic:false,bots:0},[player]);h.elapsed=5.1;Object.assign(h.riders[0],h.parcel);stepGame(h,{});assert.equal(navigationFor(h,"p").stage,"hold");
});
test("left and right instruction match actual next corner, and reroute after missed turn",()=>{
 const g=createGame({route:"bazaar",bots:0,traffic:false},[player]),r=g.riders[0];
 Object.assign(r,{x:0,z:30,yaw:0});
 Object.assign(g.parcel,{x:-54,z:0});assert.equal(navigationFor(g,"p").turn,"left");
 Object.assign(g.parcel,{x:52,z:0});assert.equal(navigationFor(g,"p").turn,"right");
 r.z=-15;assert.notEqual(navigationFor(g,"p").points[0].z,30);legal(navigationFor(g,"p").points);
});
test("AI courier can complete all sixteen delivery missions",()=>{
 for(const route of ROUTES){
   const g=createGame({mode:"race",route:route.id,bots:1,traffic:false},[player]);
   for(let i=0;i<route.time*30&&!g.ended;i++)stepGame(g,{},1/30);
   assert.equal(g.winner,"bot-0",route.id);
 }
});
