import test from "node:test";
import assert from "node:assert/strict";
import {createGame,stepGame,rushCoursesFor,snapshot} from "../src/shared/simulation.js";
import {distance,findRoadPath,isRoad,navigationFor} from "../src/shared/cityMap.js";
const p={id:"p",name:"Player"};
test("each city has three original quick circuits and each has three legal personal deliveries",()=>{
 for(const city of ["classic","lahore","karachi","islamabad"]){
  const courses=rushCoursesFor(city);assert.equal(courses.length,3);
  for(const course of courses){
   assert.equal(course.jobs.length,3);
   for(const job of course.jobs){assert.ok(isRoad(job.pickup.x,job.pickup.z,city));assert.ok(isRoad(job.drop.x,job.drop.z,city));assert.ok(distance(job.pickup,job.drop)>7);}
  }
 }
});
test("personal parcels cannot be stolen and AI finishing does not deny a player the deliveries",()=>{
 const g=createGame({city:"classic",mode:"rush",traffic:false,bots:0},[p,{id:"q",name:"Rival"}]),[a,b]=g.riders;
 g.elapsed=7;
 for(const job of g.route.jobs){Object.assign(b,job.pickup);stepGame(g,{});assert.equal(b.carrying,true);assert.equal(a.carrying,false);Object.assign(b,job.drop);stepGame(g,{});}
 assert.equal(b.deliveries,3);assert.ok(b.finishedAt);assert.equal(g.ended,false);
 assert.equal(navigationFor(g,"p").stage,"pickup");
 for(const job of g.route.jobs){Object.assign(a,job.pickup);stepGame(g,{});assert.equal(navigationFor(g,"p").stage,"drop");Object.assign(a,job.drop);stepGame(g,{});}
 assert.equal(g.ended,true);assert.equal(g.winner,"q");assert.equal(a.deliveries,3);assert.equal(a.earnings,135);assert.equal(snapshot(g,"p").ranking[0].id,"q");
});
function pilot(city,traffic){
 const g=createGame({city,mode:"rush",traffic,bots:2},[p]),r=g.riders[0];let path=[],key="",idx=0,old={...r},stuck=0;
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 for(let i=0;i<30*210&&!g.ended;i++){
   const job=g.route.jobs[r.rushStage];if(!job)break;
   const target=r.carrying?job.drop:job.pickup,goal=r.rushStage+":"+r.carrying;
   if(goal!==key||!path.length||i%150===0){path=findRoadPath(r,target,city).slice(1);key=goal;idx=0;}
   while(idx<path.length-1&&distance(r,path[idx])<(city==="classic"?3.5:5.5))idx++;
   const next=path[idx]||target,d=distance(r,next),angle=wrap(Math.atan2(r.x-next.x,r.z-next.z)-r.yaw);
   const speed=Math.abs(r.speed),desired=Math.abs(angle)>.6?3:Math.min(19,Math.max(4,Math.sqrt(d*4)));
   if(i%90===0){stuck=distance(r,old)<1.5&&!r.crash&&g.elapsed>6?stuck+1:0;old={...r};}
   stepGame(g,{p:{forward:speed<desired&&Math.abs(angle)<1.4||speed<1.8,reverse:speed>desired+1,left:angle>.07,right:angle<-.07,reset:stuck>=2}});
   if(stuck>=2){stuck=0;path=[];}
   assert.ok(isRoad(r.x,r.z,city));
 }
 assert.equal(r.deliveries,3,city);assert.ok(g.ended);assert.ok(g.elapsed<150,city);return g;
}
test("complete Street Rush through live traffic and two AI rivals with only normal player inputs",()=>{
 const g=pilot("classic",true);assert.ok(g.traffic.length>200);assert.ok(g.riders.slice(1).some(r=>r.deliveries>0));
});
test("complete regional Street Rush with live traffic and two AI rivals",()=>{
 const g=pilot("karachi",true);assert.ok(g.traffic.length>800);
});
test("near-miss boost and payout are awarded once after passing safely",()=>{
 const g=createGame({city:"classic",mode:"free",traffic:true,bots:0},[p]),r=g.riders[0];
 const loop={total:200,segments:[{a:[0,0],b:[0,-200],len:200,s:0}]};
 g.trafficActors=[{id:"car1",loop,progress:20,speed:6,desired:6,color:"#dddddd",kind:"car"}];
 g.traffic=[{id:"car1",x:0,z:-20,yaw:0,speed:6,color:"#dddddd",kind:"car"}];
 Object.assign(r,{x:3.1,z:-9,yaw:0,speed:16});
 for(let i=0;i<90;i++)stepGame(g,{p:{forward:true}});
 assert.equal(r.nearMisses,1);assert.ok(r.charge>50);assert.equal(r.crash,null);assert.ok(g.events.some(e=>e.type==="near"));
});
