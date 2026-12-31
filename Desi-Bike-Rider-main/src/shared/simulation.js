// Shared, deterministic simulation. Browser solo and server multiplayer use this engine.
import { X_ROADS, Z_ROADS, LIMIT, roadHalf, closestIndex, findRoadPath, isRoad, distance, CITIES, getCity, toWorld, worldYaw, signalAhead, toLogical, streetHalf, buildingAt, curbGuide } from "./cityMap.js";
import {getBike,BIKES,bikePerformance} from "./bikes.js";
export { X_ROADS, Z_ROADS, LIMIT, isRoad, distance };
export const GRID = X_ROADS;
export const MAX_RIDERS = 10;
export const TOP_SPEED = 125 / 3.6; // starter/equalized race speed in m/s
export const BOOST_TOP_SPEED = 175 / 3.6; // starter/equalized race boost in m/s
export const ROUTES = [
  { id: "bazaar", name: "Bazaar Sprint", detail: "Market · beginner", pickup: { x: 0, z: -76 }, drop: { x: 111, z: -173 }, pickupName:"Chai Stop",dropName:"North Parcel Hub",time:240 },
  { id: "garden", name: "Garden Run", detail: "West district · medium", pickup: { x: -112, z: 56 }, drop: { x: 111, z: -115 },pickupName:"Garden Market",dropName:"Clocktower Café",time:290 },
  { id: "night", name: "Metro Dash", detail: "Cross-city · long", pickup: { x: 172, z: -115 }, drop: { x: -171, z: 173 },pickupName:"Metro Corner",dropName:"Canal Depot",time:330 },
  { id: "oldtown", name: "Old Town Courier", detail: "Narrow streets · medium", pickup: { x: -54, z: -173 }, drop: { x: -171, z: 56 },pickupName:"Old Mill",dropName:"Bakery Square",time:280 },
  { id: "canal", name: "Canal Express", detail: "Southern district · long", pickup: {x:52,z:173},drop:{x:229,z:-58},pickupName:"Canal Café",dropName:"East Market",time:320 },
  { id: "college", name: "College Rush", detail: "North district · medium", pickup:{x:-112,z:-58},drop:{x:0,z:-230},pickupName:"Library Road",dropName:"College Gate",time:260 },
  { id: "riverside", name: "Riverside Run", detail: "West ring · long",pickup:{x:-228,z:0},drop:{x:172,z:230},pickupName:"Riverside Shop",dropName:"South Station",time:360 },
  { id: "station", name: "Station Shift", detail: "East district · medium",pickup:{x:111,z:0},drop:{x:172,z:-173},pickupName:"Station Market",dropName:"Northern Depot",time:280 },
  { id:"airport",name:"Airport Dispatch",detail:"Across the city",pickup:{x:294,z:-292},drop:{x:354,z:292},pickupName:"North Cargo Office",dropName:"Airport Depot",time:470 },
  { id:"university",name:"University Rush",detail:"Northwest",pickup:{x:-352,z:-292},drop:{x:111,z:-357},pickupName:"Campus Gate",dropName:"Book Bazaar",time:440 },
  { id:"river",name:"River District",detail:"West to south",pickup:{x:-420,z:114},drop:{x:-112,z:355},pickupName:"Riverfront Café",dropName:"South Market",time:420 },
  { id:"workshop",name:"Workshop Express",detail:"Southern district",pickup:{x:0,z:292},drop:{x:294,z:355},pickupName:"Workshop Depot",dropName:"River Warehouse",time:350 },
  { id:"ring",name:"City Ring Challenge",detail:"Long distance",pickup:{x:-352,z:230},drop:{x:420,z:-292},pickupName:"Lakeside Stop",dropName:"East Bypass Hub",time:560 },
  { id:"north",name:"Hill View Drop",detail:"North district",pickup:{x:52,z:-292},drop:{x:-294,z:-420},pickupName:"Hill View Market",dropName:"North Terminal",time:440 },
  { id:"industrial",name:"Industrial Run",detail:"East to west",pickup:{x:294,z:56},drop:{x:-294,z:114},pickupName:"Industrial Gate",dropName:"West Mill",time:460 },
  { id:"south",name:"Southside Sprint",detail:"Outer city",pickup:{x:172,z:292},drop:{x:-228,z:420},pickupName:"Southside Diner",dropName:"Canal Terminal",time:440 }
];
const routeNames={
 lahore:["Heritage Gate","Canal Market","Fort Street","Gardens Exchange","Railway Corner","Liberty Depot","Northern Bazaar","South Food Lane","River Exchange","Old Town Dispatch","East Workshop","West Parcel Hub"],
 karachi:["Harbour Terminal","Clifton Bazaar","Fishing Wharf","Coastal Market","City Cargo","Sea Breeze Café","Old Port","Tower Square","Dockyard Hub","Harbour Road","East Market","South Station"],
 islamabad:["Hill View Pavilion","Green Market","Civic Plaza","Forest Gate","Campus Store","Lake Depot","Hill Campus","Central Station","Northern Park","West Gardens","East Plaza","South Terminal"]
};
const regionalRoutes=Object.fromEntries(CITIES.filter(c=>c.id!=="classic").map(c=>{
 const names=routeNames[c.id],coords=[[-6,-5,8,7],[6,6,-7,-7],[-5,-6,9,7],[6,-7,-8,6],[-8,3,8,-6],[7,6,-7,-8]];
 return [c.id,coords.map(([a,b,d,e],i)=>({
  id:c.id+"-"+(i+1),name:names[i*2]+" Run",detail:"Cross-city delivery",pickupName:names[i*2],dropName:names[i*2+1],
  pickup:toWorld(c,c.x[10+a],c.z[10+b]),drop:toWorld(c,c.x[10+d],c.z[10+e]),time:720
 }))];
}));
// Three cross-city courier circuits per city. Every pickup/drop pair spans
// multiple districts so Street Rush no longer generates short local hops.
export const rushCoursesFor=cityId=>{
 const c=getCity(cityId),last=c.x.length-1,lo=1,hi=last-1,mid=Math.round(last/2);
 const wx=(ix,iz)=>toWorld(c,c.x[ix],c.z[iz]);
 const layouts=[
  [[lo,lo,hi,hi-1],[hi,hi-1,lo,hi],[lo,hi,hi,lo]],
  [[hi,lo,lo,hi-1],[lo,hi-1,hi,hi],[hi,hi,lo,lo]],
  [[lo,hi,hi,lo],[hi,lo,lo,hi],[lo,hi-1,hi,hi]]
 ];
 const names=[
  ["Northwest Chai House","Southeast Parcel Centre","East Canal Kitchen","West Market Dispatch","West Bazaar Café","East Terminal"],
  ["East Harbour Café","West Township Depot","West Food Street","East Courier Hub","East Market Kitchen","West Terminal"],
  ["North Hill Café","South Civic Delivery","South Garden Store","North Campus Hub","North Campus Kitchen","South Terminal"]
 ];
 return layouts.map((legs,k)=>{
  const jobs=legs.map(([a,b,d,e],i)=>({pickup:wx(a,b),drop:wx(d,e),pickupName:names[k][i*2],dropName:names[k][i*2+1]}));
  return {id:c.id+"-rush-long-"+k,name:["Cross-City Express","District-to-District","Outer Ring Delivery"][k],detail:"Long-distance · three cross-city deliveries",...jobs[0],jobs,time:1500};
 });
};
export const routesFor=(city,mode)=>mode==="rush"?rushCoursesFor(city):(city==="classic"?ROUTES.filter(r=>distance(r.pickup,r.drop)>=300):regionalRoutes[city]||ROUTES);
export const SKINS = [
  { id: "chai", name: "Chai Express", color: "#fcaf46" },
  { id: "rocket", name: "Rocket Rider", color: "#e45646" },
  { id: "mint", name: "Mint Courier", color: "#47b8a8" },
  { id: "blue", name: "Blue Dispatch", color: "#5c86ef" },
  { id: "plum", name: "Gully Rush", color: "#9a61c7" },
  { id: "gold", name: "Dawat Drop", color: "#dca740" },
  { id: "forest", name: "Green Route", color: "#638b46" },
  { id: "coral", name: "Parcel Point", color: "#ea856e" },
  {id:"neon",name:"Night Runner",color:"#baff36",cost:120},{id:"chrome",name:"Silver Bullet",color:"#a6bccd",cost:250},{id:"royal",name:"Royal Courier",color:"#eabd42",cost:400}
];
export const EMPTY_INPUT = { forward: false, reverse: false, left: false, right: false, boost: false, bump: false, drift: false, reset: false };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function sanitizeOptions(raw = {}) {
  raw=raw&&typeof raw==="object"?raw:{};
  const city=getCity(raw.city).id,courses=routesFor(city,raw.mode);
  return {
    city,
    route: (raw.route==="random"||courses.some(r => r.id === raw.route)) ? raw.route : courses[0].id,
    mode: ["rush","race", "hold", "free"].includes(raw.mode) ? raw.mode : "race",
    traffic: raw.traffic !== false,
    night: raw.night === true,
    bots: clamp(Number.isFinite(Number(raw.bots)) ? Math.floor(Number(raw.bots)) : 3, 0, 5)
  };
}
export function makeRider(id, name, color, i, bot = false, cityId="classic",bikeId="classic70") {
  const positions = Array.from({length:10},(_,n)=>[n%2?-2.65:2.65,20+Math.floor(n/2)*9]);
  const p = positions[i % positions.length],c=getCity(cityId),world=toWorld(c,p[0],p[1]);
  return { id, name: String(name || "Rider").slice(0, 20), color, bot,bike:getBike(bikeId).id,
    x: world.x, z: world.z, yaw: worldYaw(c,p[0],p[1],0,-1), speed: 0, lean: 0, steerer: 0, held: 0,
    boost: 0, shield: 0, charge: 50, crashUntil: 0, recoverUntil: 0, crash: null, bumpUntil: 0,
    route: [], goalKey: "", lastBump: false, lastBoost: false, lastReset:false, steering:0, timeCredit:0, earnings:0, activeTime:0, deliveries:0, carrying:false, rushStage:0, streak:0, bestStreak:0, nearMisses:0, crashes:0, resetAt:0, botIndex:i };
}
// Precomputed continuous lane loops. Rounded Bézier junctions avoid teleporting cars.
const TRAFFIC_COLORS=["#d3a757","#9c393c","#456d98","#e1e3dd","#5b827a","#706b7d","#b3a28c","#314050"];
export const TRAFFIC_DIM={car:[1.85,4.3],truck:[2.45,6.9],van:[2.02,4.9],bus:[2.55,8.0],rickshaw:[1.42,2.7],motorcycle:[.78,2.05]};
const kinds=["car","car","van","car","rickshaw","truck","car","motorcycle","bus","car","rickshaw"];
function laneLoop(x,X,z,Z,reverse=false,c=getCity("classic")){
  let corners=[[x,z],[X,z],[X,Z],[x,Z]];if(reverse)corners=corners.reverse();
  const points=[],offset=2.7,radius=5.3;
  for(let i=0;i<corners.length;i++){
    const a=corners[(i+3)%4],b=corners[i],c=corners[(i+1)%4],u=[Math.sign(b[0]-a[0]),Math.sign(b[1]-a[1])],v=[Math.sign(c[0]-b[0]),Math.sign(c[1]-b[1])];
    const p=[b[0]-u[0]*radius+u[1]*offset,b[1]-u[1]*radius-u[0]*offset];
    const q=[b[0]+v[0]*radius+v[1]*offset,b[1]+v[1]*radius-v[0]*offset];
    const k=[b[0]+u[1]*offset+v[1]*offset,b[1]-u[0]*offset-v[0]*offset];
    for(let j=0;j<=10;j++){const t=j/10,h=1-t;points.push([h*h*p[0]+2*h*t*k[0]+t*t*q[0],h*h*p[1]+2*h*t*k[1]+t*t*q[1]]);}
  }
  let track=points;
  if(c.id!=="classic"){
    track=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/9));
      for(let j=0;j<n;j++){const t=j/n,p=toWorld(c,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);track.push([p.x,p.z]);}
    }
  }
  let total=0;const segments=track.map((a,i)=>{const b=track[(i+1)%track.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);const s=total;total+=len;return {a,b,len,s};});
  return {segments,total};
}
const LOOPS=[];
for(let i=0;i<X_ROADS.length-1;i++)for(let j=0;j<Z_ROADS.length-1;j++)LOOPS.push(laneLoop(X_ROADS[i],X_ROADS[i+1],Z_ROADS[j],Z_ROADS[j+1],(i+j)%2===1));
const CENTRAL=[];
for(let i=4;i<10;i++)for(let j=4;j<10;j++)CENTRAL.push(laneLoop(X_ROADS[i],X_ROADS[i+1],Z_ROADS[j],Z_ROADS[j+1],(i+j)%2===0));
const MAIN=[];
for(let i=0;i<7;i++)MAIN.push(laneLoop(X_ROADS[i],X_ROADS[14-i],Z_ROADS[i],Z_ROADS[14-i],i%2===0));
const trafficPaths=[...LOOPS,...CENTRAL,...MAIN];
function trafficAt(actor,cityId="classic"){
  const {loop}=actor,p=actor.progress%loop.total;
  let lo=0,hi=loop.segments.length-1;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(loop.segments[mid].s<=p)lo=mid;else hi=mid-1;}
  const {a,b,len,s}=loop.segments[lo],t=(p-s)/(len||1);
  const yaw=Math.atan2(a[0]-b[0],a[1]-b[1]),x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,offset=actor.lateral||0;
  const px=x+Math.cos(yaw)*offset,pz=z-Math.sin(yaw)*offset,legal=!offset||isRoad(px,pz,cityId);
  return {id:actor.id,x:legal?px:x,z:legal?pz:z,yaw,color:actor.color,kind:actor.kind,speed:actor.speed,braking:!!actor.braking,turning:Math.abs(actor.lateral||0)>.6};
}
const regionalPaths=new Map();
function makeTraffic(cityId){
  const c=getCity(cityId);
  if(c.id!=="classic"){
    if(!regionalPaths.has(c.id)){
      const loops=[];
      for(let i=0;i<c.x.length-1;i++)for(let j=0;j<c.z.length-1;j++){
        loops.push(laneLoop(c.x[i],c.x[i+1],c.z[j],c.z[j+1],(i+j)%2===1,c));
        loops.push(laneLoop(c.x[i],c.x[i+1],c.z[j],c.z[j+1],(i+j)%2===0,c));
      }
      regionalPaths.set(c.id,loops);
    }
    const loops=regionalPaths.get(c.id),actors=loops.map((loop,i)=>{
      const kind=kinds[i%kinds.length],desired=kind==="bus"?9:kind==="truck"?8.5:kind==="rickshaw"?8:12+i%4;
      return {id:"traffic"+i,loop,progress:(i*83.17+31)%loop.total,speed:desired,desired,kind,color:TRAFFIC_COLORS[i%8]};
    });
    // Extra traffic densely populates the central avenues and spawning boulevard.
    const ix=10,iz=10;
    for(let k=0;k<24;k++){
      const a=c.x[ix-1+(k%3)],b=c.x[ix+(k%3)],z=c.z[iz-1-((k>>2)%2)],Z=c.z[iz+1+((k>>2)%2)];
      const loop=laneLoop(a,b,z,Z,k%2===0,c),kind=kinds[k%kinds.length],desired=kind==="bus"?9:10+k%4;
      actors.push({id:"extra"+k,loop,progress:(k*39.1+17)%loop.total,speed:desired,desired,kind,color:TRAFFIC_COLORS[k%8]});
    }
    const north=laneLoop(0,c.x[11],c.z[7],c.z[11],false,c),south=laneLoop(0,c.x[11],c.z[7],c.z[11],true,c);
    const spots=[[-2.7,-38],[-2.7,-94],[-2.7,-158],[-2.7,-231],[-2.7,-310],[-2.7,-381],[2.7,-61],[2.7,-125],[2.7,-211],[2.7,-278],[2.7,-350],[2.7,82]];
    for(let i=0;i<spots.length;i++){
      const actor=actors[actors.length-1-i],target=toWorld(c,spots[i][0],spots[i][1]),loop=i<6?north:south;actor.loop=loop;
      let best=Infinity;
      for(const seg of loop.segments){
        const t=clamp(((target.x-seg.a[0])*(seg.b[0]-seg.a[0])+(target.z-seg.a[1])*(seg.b[1]-seg.a[1]))/(seg.len*seg.len),0,1);
        const d=Math.hypot(target.x-seg.a[0]-(seg.b[0]-seg.a[0])*t,target.z-seg.a[1]-(seg.b[1]-seg.a[1])*t);
        if(d<best){best=d;actor.progress=seg.s+seg.len*t;}
      }
    }
    return actors;
  }
  const actors=[];
  for(let i=0;i<trafficPaths.length+104;i++){
    const loop=i<trafficPaths.length?trafficPaths[(i*37)%trafficPaths.length]:CENTRAL[(i*13)%CENTRAL.length];
    const kind=kinds[i%kinds.length],desired=kind==="bus"?8:kind==="truck"?8.5:kind==="rickshaw"?8:10+i%4;
    actors.push({id:"traffic"+i,loop,progress:((i*83.17+31)%loop.total),speed:desired,desired,color:TRAFFIC_COLORS[i%8],kind});
  }
  // Keep the starting boulevard visibly busy from the first frame, without spawning on the riders.
  const north=laneLoop(0,52,-115,56,false),south=laneLoop(0,52,-115,56,true);
  const positions=[{loop:north,x:-2.7,z:-10},{loop:north,x:-2.7,z:-53},{loop:north,x:-2.7,z:-94},{loop:south,x:2.7,z:-25},{loop:south,x:2.7,z:-78},{loop:south,x:2.7,z:37}];
  positions.forEach((q,n)=>{const actor=actors[actors.length-1-n];actor.loop=q.loop;let best=Infinity;for(const seg of q.loop.segments){const t=clamp(((q.x-seg.a[0])*(seg.b[0]-seg.a[0])+(q.z-seg.a[1])*(seg.b[1]-seg.a[1]))/(seg.len*seg.len),0,1),dx=q.x-(seg.a[0]+(seg.b[0]-seg.a[0])*t),dz=q.z-(seg.a[1]+(seg.b[1]-seg.a[1])*t),d=dx*dx+dz*dz;if(d<best){best=d;actor.progress=seg.s+seg.len*t;}}});
  return actors;
}
function updateTraffic(game,dt=0){
  if(!game.options.traffic){game.traffic=[];return;}
  if(!game.trafficActors)game.trafficActors=makeTraffic(game.options.city);
  // Broad phase nearby-vehicle lookup; cars ease off when following another vehicle.
  const previous=game.traffic,cell=12,buckets=new Map();
  if(dt)for(const v of previous){const k=Math.floor(v.x/cell)+","+Math.floor(v.z/cell);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(v);}
  game.traffic=game.trafficActors.map((actor,i)=>{
    if(dt&&previous[i]){
      const v=previous[i],ux=-Math.sin(v.yaw),uz=-Math.cos(v.yaw),cx=Math.floor(v.x/cell),cz=Math.floor(v.z/cell);
      const rush=game.options.mode==="rush",phase=game.elapsed*.57+i*1.73;
      let wanted=actor.desired*(rush?(.92+.15*Math.sin(phase)):1),blocked=false;
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const q of buckets.get((cx+a)+","+(cz+b))||[]){
        if(q.id===v.id)continue;
        const dx=q.x-v.x,dz=q.z-v.z,ahead=dx*ux+dz*uz,lateral=Math.abs(dx*uz-dz*ux);
        if(ahead>0&&ahead<12&&lateral<1.5&&Math.cos(q.yaw-v.yaw)>.65){
          const safe=(TRAFFIC_DIM[v.kind][1]+TRAFFIC_DIM[q.kind][1])/2+1.1;
          wanted=Math.min(wanted,Math.max(0,(ahead-safe)*1.5));blocked=true;
        }
      }
      if((game.countdown&&game.elapsed<game.countdown+3)||rush){
        for(const q of game.riders){
          const dx=q.x-v.x,dz=q.z-v.z,ahead=dx*ux+dz*uz,lateral=Math.abs(dx*uz-dz*ux);
          if(ahead>0&&ahead<16&&lateral<2.4)wanted=Math.min(wanted,Math.max(0,(ahead-6)*1.2));
        }
      }
      if(game.options.city!=="classic"){
        const signal=signalAhead(getCity(game.options.city),v.x,v.z,v.yaw,game.elapsed,36);
        // Brake for the vehicle's front bumper before the stop line. In the intersection, proceed.
        if(signal&&signal.state!=="green"){
          const gap=signal.distance-TRAFFIC_DIM[v.kind][1]/2-.5;
          wanted=Math.min(wanted,Math.sqrt(2*6*Math.max(0,gap)));
        }
      }
      // Arcade drivers sometimes use adjacent space, but never teleport or leave the road.
      if(rush){
        const wish=blocked&&i%4===0&&actor.kind!=="truck"&&actor.kind!=="bus"?1.5*Math.sin(i*31):0;
        actor.lateral=(actor.lateral||0)+clamp(wish-(actor.lateral||0),-.7*dt,.7*dt);
      }
      actor.braking=wanted<actor.speed-1.5;
      actor.speed+=clamp(wanted-actor.speed,-9*dt,3.5*dt);
      actor.progress+=actor.speed*dt;
    }
    return trafficAt(actor,game.options.city);
  });
}
export function createGame(options, players) {
  options=sanitizeOptions(options);
  const courses=routesFor(options.city,options.mode),route=options.route==="random"?courses[Math.floor(Math.random()*courses.length)]:courses.find(r=>r.id===options.route)||courses[0];
  const riders=players.slice(0,MAX_RIDERS).map((p,i)=>makeRider(p.id,p.name,p.color||SKINS[i%4].color,i,false,options.city,p.bike));
  const numBots=options.mode==="free"?0:Math.min(options.bots,Math.max(0,6-riders.length));
  for(let i=0;i<numBots;i++) riders.push(makeRider("bot-"+i,["Bunty","Sherry","Raja","Mahi","Zoya"][i],SKINS[(i+1)%4].color,riders.length,true,options.city,BIKES[i%3].id));
  const g={ options, route, riders, elapsed:0, timeLeft:options.mode==="hold"?90:route.time,
    parcel:{ ...route.pickup, holder:null, unlock:0 }, traffic:[],
    items:[{id:"boost0",x:-54,z:-24,type:"boost",next:0},{id:"shield0",x:52,z:18,type:"shield",next:0},{id:"boost1",x:25,z:0,type:"boost",next:0},{id:"shield1",x:-24,z:56,type:"shield",next:0},{id:"boost2",x:111,z:-85,type:"boost",next:0},{id:"shield2",x:-112,z:88,type:"shield",next:0},{id:"boost3",x:172,z:145,type:"boost",next:0},{id:"shield3",x:-171,z:-142,type:"shield",next:0}],
    events:[],eventSeq:0, contacts:new Set(), ended:false,winner:null, countdown:options.mode==="free"?0:3, raceClock:0 };
  if(options.city!=="classic"){
    const c=getCity(options.city);
    g.items=Array.from({length:84},(_,i)=>{
      const xi=(i*7+3)%c.x.length,zi=(i*11+5)%c.z.length,vertical=i%2===0;
      const p=vertical?toWorld(c,c.x[xi]+(i%3-1)*2,c.z[zi]+18):toWorld(c,c.x[xi]+18,c.z[zi]+(i%3-1)*2);
      const atGrid=Math.hypot(p.x,p.z)<72;
      return {id:"item"+i,...(atGrid?toWorld(c,c.x[xi],c.z[zi]-85):p),type:["boost","shield","slick","pulse"][i%4],next:0};
    });
    // A short starting countdown for fair competitive launches; free ride begins immediately.
    g.countdown=options.mode==="free"?0:3;
    if(options.mode==="hold"){
      g.parcel={...toWorld(c,c.x[10],c.z[9]),holder:null,unlock:0};g.timeLeft=180;
      g.route={...g.route,pickupName:"Central parcel point",pickup:{x:g.parcel.x,z:g.parcel.z}};
    }
  }
  const c=getCity(options.city);
  // Original grid positions are aligned on the same boulevard, not aimed into adjacent bikes.
  for(const r of riders)r.recoverUntil=g.countdown?g.countdown+3.1:0;
  // Place collectibles and surface details deterministically away from the launch grid.
  for(let i=0;i<48;i++){
    const xi=(i*7+2)%c.x.length,zi=(i*11+3+Math.floor(i/c.x.length)*5)%c.z.length;
    const pos=toWorld(c,c.x[xi]+(i%2?2.6:-2.6),c.z[zi]+13);
    if(isRoad(pos.x,pos.z,c.id)&&Math.hypot(pos.x,pos.z)>70)g.items.push({id:"coin"+i,...pos,type:"coin",next:0});
  }
  g.hazards=hazardsFor(c.id);
  updateTraffic(g);
  if(g.countdown&&g.trafficActors){
    for(let i=0;i<g.traffic.length;i++){
      const actor=g.trafficActors[i];
      for(let attempts=0;attempts<18&&g.riders.some(r=>distance(g.traffic[i],r)<11);attempts++){
        actor.progress+=13;g.traffic[i]=trafficAt(actor,g.options.city);
      }
    }
  }
  return g;
}
export function hazardsFor(cityId){
  const c=getCity(cityId),out=[];
  for(let i=0;i<c.x.length-1;i++)for(let j=0;j<c.z.length-1;j++){
    if((i*5+j*3)%11!==0)continue;
    const x=c.x[i],z=(c.z[j]+c.z[j+1])/2,kind=(i+j)%2?"breaker":"pothole";
    const p=toWorld(c,x+(kind==="pothole"?2.7:0),z);
    if(Math.hypot(p.x,p.z)<86)continue;
    out.push({...p,id:i+":"+j,kind,yaw:worldYaw(c,x,z,0,-1),width:kind==="breaker"?streetHalf(c,"x",i)*2-1:1.6});
  }
  return out;
}
function event(g,type,rider,extra={}) {
  g.events.push({id:++g.eventSeq,type,rider:rider.id,at:g.elapsed,...extra});
  if(g.events.length>60)g.events.shift();
}
function currentRushJob(g,r){return g.route.jobs?.[r.rushStage];}
function targetFor(g,r){const job=currentRushJob(g,r);if(g.options.mode==="rush"&&job)return r.carrying?job.drop:job.pickup;return g.parcel.holder===r.id?g.route.drop:g.riders.find(p=>p.id===g.parcel.holder)||g.parcel;}
export function resetRider(g,r){
  const c=getCity(g.options.city),p=toLogical(c,r.x,r.z),xi=closestIndex(c.x,p.x),zi=closestIndex(c.z,p.z);
  const goal=g.options.mode==="free"?{x:r.x-Math.sin(r.yaw)*80,z:r.z-Math.cos(r.yaw)*80}:targetFor(g,r);
  const candidates=[];
  for(const d of [0,4,-4,8,-8,13,-13])for(const lane of [0,-2.6,2.6]){
    for(const pos of [toWorld(c,c.x[xi]+lane,clamp(p.z+d,-c.limit+5,c.limit-5)),toWorld(c,clamp(p.x+d,-c.limit+5,c.limit-5),c.z[zi]+lane)]){
      if(!isRoad(pos.x,pos.z,c.id))continue;
      const blocked=g.riders.some(q=>q!==r&&distance(q,pos)<3.3)||g.traffic.some(q=>distance(q,pos)<4.5);
      candidates.push({...pos,score:distance(pos,r)+(blocked?100:0)});
    }
  }
  for(const pos of candidates.sort((a,b)=>a.score-b.score)){
    const path=findRoadPath(pos,goal,c),next=path.find(q=>distance(pos,q)>8)||goal;
    const yaw=Math.atan2(pos.x-next.x,pos.z-next.z);
    if(!isRoad(pos.x-Math.sin(yaw)*5,pos.z-Math.cos(yaw)*5,c.id))continue;
    r.x=pos.x;r.z=pos.z;r.yaw=yaw;break;
  }
  r.crash=null;r.crashUntil=0;r.speed=0;r.lean=0;r.steerer=0;r.steering=0;r.drifting=false;r.recoverUntil=g.elapsed+2;r.route=[];r.goalKey="";r.lastBoost=false;r.boost=0;r.resetAt=g.elapsed+2;
}
function pickup(g,r){g.parcel.holder=r.id;const bonus=g.options.mode==="race"&&!r.picked?10:0;if(bonus){r.picked=true;r.charge=clamp(r.charge+25,0,100);r.timeCredit+=bonus;r.earnings+=10;}event(g,"pickup",r,{bonus});}
function dropParcel(g,r) {
  if(g.parcel.holder===r.id) {
    const drop=isRoad(r.x,r.z,g.options.city)?r:curbGuide(r.x,r.z,r.yaw,g.options.city);
    g.parcel.holder=null;g.parcel.x=drop.x;g.parcel.z=drop.z;g.parcel.unlock=g.elapsed+.85;
    event(g,"drop",r);
  }
}
function botInput(g,r) {
  if(g.countdown&&g.elapsed<g.countdown+1.5)return {...EMPTY_INPUT,forward:true};
  const owner=g.riders.find(p=>p.id===g.parcel.holder);
  const c=getCity(g.options.city);
  const holdGoal=c.id==="classic"?{x:r.x<0?111:-112,z:r.z<0?114:-115}:toWorld(c,c.x[r.x<0?12:8],c.z[r.z<0?12:8]);
  const job=currentRushJob(g,r);
  const goal=g.options.mode==="rush"&&job?(r.carrying?job.drop:job.pickup):g.parcel.holder===r.id ? (g.options.mode==="hold"?holdGoal:g.route.drop) : (owner || g.parcel);
  const key=Math.round(goal.x/10)+":"+Math.round(goal.z/10);
  if((r.botCheckAt||0)<=g.elapsed){
    const last=r.botCheckPos;
    if(last&&distance(r,last)<2.8&&distance(r,goal)>6){
      r.goalKey="";r.stalled=(r.stalled||0)+1;
      if(g.options.mode==="rush"&&r.stalled>=3&&!r.crash){resetRider(g,r);r.stalled=0;}
    }else r.stalled=0;
    r.botCheckAt=g.elapsed+1.4;r.botCheckPos={x:r.x,z:r.z};
  }
  if(!r.route.length || key!==r.goalKey) {
    r.goalKey=key;
    r.route=findRoadPath(r,goal,g.options.city).slice(1);

  }
  while(r.route.length>1 && distance(r,r.route[0])<5)r.route.shift();
  const target=r.route[0]||goal;
  const delta=wrap(Math.atan2(-(target.x-r.x),-(target.z-r.z))-r.yaw);
  let close=distance(r,target)<13;
  if(g.options.city!=="classic"&&r.route.length>1){
    const a=r.route[0],b=r.route[1],ax=a.x-r.x,az=a.z-r.z,bx=b.x-a.x,bz=b.z-a.z;
    const dot=(ax*bx+az*bz)/(Math.hypot(ax,az)*Math.hypot(bx,bz)||1);
    close=distance(r,target)<22&&dot<.68;
  }
  const hesitate=Math.sin(g.elapsed*.83+r.botIndex*2.1)>.985&&distance(r,goal)>20;
  let forward=(!hesitate&&(Math.abs(delta)<.95 && (!close||Math.abs(r.speed)<10)) || Math.abs(r.speed)<1);
  if(g.options.mode==="rush"&&g.options.traffic&&Math.abs(r.speed)>7){
    const ux=-Math.sin(r.yaw),uz=-Math.cos(r.yaw);
    if(g.traffic.some(v=>{const dx=v.x-r.x,dz=v.z-r.z,d=dx*ux+dz*uz;return d>0&&d<9&&Math.abs(dx*uz-dz*ux)<1.9&&v.speed<r.speed-2;}))forward=false;
  }
  return {...EMPTY_INPUT,forward, reverse:!forward && Math.abs(r.speed)>5,
    left:delta>.09,right:delta<-.09,
    boost:Math.abs(delta)<.15&&!close&&r.charge>75,
    bump:owner&&owner.id!==r.id&&distance(r,owner)<3.1};
}
export function crashStage(r,elapsed){
  if(!r?.crash||elapsed>=r.crash.end)return null;
  const t=elapsed-r.crash.start;
  return t<.38?"fall":t<.65?"down":t<1.04?"rise":t<1.78?"walk":t<2.08?"lift":t<2.45?"remount":"ready";
}
function startCrash(g,r,other,impact,forced=false){
  const major=Math.abs(r.speed)>=11.5&&impact>=10&&r.recoverUntil<=g.elapsed;
  r.shakeAt=g.elapsed;
  const cross=(other.x-r.x)*Math.cos(r.yaw)-(other.z-r.z)*Math.sin(r.yaw);
  if(major){
    r.crashes++;r.streak=0;
    const side=cross>0?-1:1;
    r.crash={start:g.elapsed,end:g.elapsed+2.45,side,impact,speed:r.speed,slide:0};
    r.recoverUntil=g.elapsed+4.45;r.crashUntil=g.elapsed+2.45;r.speed*=.44;
    dropParcel(g,r);
  }else{r.speed*=impact<4?.82:.62;r.crashUntil=g.elapsed+.16;}
  event(g,"crash",r,{kind:other.kind||"rider",major,impact});
}
function moveRider(g,r,input,dt) {
  if(input.reset&&!r.lastReset&&g.elapsed>=r.resetAt&&!r.crash){resetRider(g,r);event(g,"reset",r);r.lastReset=true;return;}
  r.lastReset=!!input.reset;
  if(r.expired||r.finishedAt!=null||g.elapsed<(r.launchUntil||0))return;
  if(r.crash){
    if(!r.bot){r.boost=0;r.lastBoost=false;}
    if(g.elapsed<r.crash.end){
      const t=g.elapsed-r.crash.start;
      r.speed=t<.38?r.crash.speed*.47*Math.max(0,1-t/.38):0;
      const nx=r.x-Math.sin(r.yaw)*r.speed*dt,nz=r.z-Math.cos(r.yaw)*r.speed*dt;
      if(isRoad(nx,nz,g.options.city)){r.crash.slide+=Math.abs(r.speed)*dt;r.x=nx;r.z=nz;}
      r.drifting=false;r.lean=0;r.steerer=0;return;
    }
    resetRider(g,r);r.lastBump=false;event(g,"recover",r);return;
  }
  const throttle=Number(!!input.forward)-Number(!!input.reverse), steer=(Number(!!input.left)-Number(!!input.right))*(r.slickUntil>g.elapsed?-1:1);
  if(r.bot){
    if(input.boost&&!r.lastBoost&&r.charge>=25){r.charge-=25;r.boost=g.elapsed+3.5;event(g,"boost",r);}
    r.lastBoost=!!input.boost;
  }else{
    const active=!!input.boost&&!!input.forward&&!input.reverse&&r.charge>0;
    if(active&&!r.lastBoost)event(g,"boost",r);
    r.charge=active?Math.max(0,r.charge-25/3.5*dt):r.charge;
    r.boost=active?g.elapsed+dt*2:0;r.lastBoost=active;
  }
  const player=g.riders.find(p=>!p.bot),gap=player?distance(r,player):0;
  const perf=bikePerformance(r.bike,r.bot||g.equalBikes);
  const max=r.bot?(g.options.mode==="rush"?13.3+(r.botIndex%5)*.62:Math.min(20,16.7+(r.botIndex%5)*.45+(gap>70&&player.speed>12?1.1:0))):perf.top/3.6;
  const boosted=r.boost>g.elapsed;
  const cap=!r.bot&&boosted?perf.boost/3.6:max;
  if(throttle){
    const braking=Math.abs(r.speed)>.1&&Math.sign(r.speed)!==throttle;
    // After boost expires, return smoothly to cruising speed rather than snapping to the cap.
    if(!r.bot&&throttle>0&&r.speed>cap)r.speed=Math.max(cap,r.speed-3.2*dt);
    else r.speed=clamp(r.speed+throttle*(braking?18:boosted?13:8.5)*(r.bot?1:braking?perf.brake:throttle<0?1:perf.accel)*dt,-5,Math.max(cap,r.speed));
  }else r.speed=Math.sign(r.speed)*Math.max(0,Math.abs(r.speed)-3.2*dt);
  if(r.crashUntil>g.elapsed)r.speed=clamp(r.speed,-3,8);
  const v=Math.abs(r.speed),steerPower=r.bot?clamp(v/2.5,.12,1):clamp(v/4.8,.05,1);
  r.steering=r.bot?steer:r.steering+(steer-r.steering)*Math.min(1,dt*(steer?12:17));
  r.drifting=!!input.drift&&Math.abs(steer)>.1&&v>6;
  if(r.drifting)r.speed=Math.sign(r.speed)*Math.max(0,v-2.7*dt/perf.grip);
  r.yaw=wrap(r.yaw+r.steering*steerPower*(r.speed<0?-1:1)*(r.bot?2:Math.max(.55,2.22-v*.052))*(r.drifting?1.55:1)*perf.handling*dt);
  if(!r.bot&&!steer&&v>5&&r.speed>0&&g.options.city!=="classic"){
    const c=getCity(g.options.city),p=toLogical(c,r.x,r.z),xi=closestIndex(c.x,p.x),zi=closestIndex(c.z,p.z);
    const dx=Math.abs(p.x-c.x[xi]),dz=Math.abs(p.z-c.z[zi]);
    if((dx<streetHalf(c,"x",xi)&&dz>streetHalf(c,"z",zi)+3)||(dz<streetHalf(c,"z",zi)&&dx>streetHalf(c,"x",xi)+3)){
      const vertical=dx<dz,a=vertical?worldYaw(c,p.x,p.z,0,-1):worldYaw(c,p.x,p.z,-1,0);
      const angle=wrap(a-r.yaw),err=Math.abs(angle)<Math.PI/2?angle:wrap(a+Math.PI-r.yaw);
      // Align gently to the local curved road only when already pointing along it.
      if(Math.abs(err)<.25)r.yaw=wrap(r.yaw+err*Math.min(1,dt*1.8));
    }
  }
  const slip=r.drifting?r.steering*v*.14/perf.grip:0;
  const dx=(-Math.sin(r.yaw)*r.speed+Math.cos(r.yaw)*slip)*dt,dz=(-Math.cos(r.yaw)*r.speed-Math.sin(r.yaw)*slip)*dt;
  const nx=r.x+dx,nz=r.z+dz;
  const city=g.options.city;
  if(isRoad(nx,nz,city)){r.x=nx;r.z=nz;}
  else {
    const c=getCity(city),p=toLogical(c,r.x,r.z),i=closestIndex(c.x,p.x),j=closestIndex(c.z,p.z);
    const nearCorner=Math.abs(p.x-c.x[i])<streetHalf(c,"x",i)+3&&Math.abs(p.z-c.z[j])<streetHalf(c,"z",j)+3;
    const turning=Math.abs(steer)>.1||Math.abs(r.steering)>.15;
    const guide=curbGuide(nx,nz,r.yaw,c,r.speed<0);
    const crossAngle=Math.abs(wrap(guide.yaw-r.yaw));
    // Only a direct approach to a real street-facing building can cross the curb.
    // Turning players and AI stay on the roadway instead of hitting invisible walls.
    let approachingBuilding=false;
    if(!turning&&!nearCorner&&!r.bot&&r.speed>0&&crossAngle>.75){
      for(let t=0;t<=10;t+=.6){
        if(buildingAt(nx-Math.sin(r.yaw)*t,nz-Math.cos(r.yaw)*t,c)){approachingBuilding=true;break;}
      }
    }
    if(buildingAt(nx,nz,c)){
      if(g.elapsed>=(r.wallAt||0)&&v>1.1){
        r.wallAt=g.elapsed+.75;startCrash(g,r,{x:nx,z:nz,kind:"building"},v);
      }else r.speed*=.75;
      if(!r.crash){r.x=guide.x;r.z=guide.z;}
    }else if(approachingBuilding){
      r.x=nx;r.z=nz;
    }else{
      // Preserve forward motion and help the bike follow the curb into the turn.
      // No crash event / meme clip for pavement contact.
      r.x=guide.x;r.z=guide.z;
      r.yaw=wrap(r.yaw+wrap(guide.yaw-r.yaw)*Math.min(1,dt*(turning?9:5)));
      r.speed*=Math.max(.88,1-dt*(turning?1.3:2)/perf.grip);
      if(g.elapsed>=(r.wallAt||0)&&v>1.1){r.shakeAt=g.elapsed;r.wallAt=g.elapsed+.35;}
      r.cleanTurn=0;
    }
  }
  if(!r.bot&&v>6&&v<18&&Math.abs(r.steering)>.4&&!r.crash&&g.elapsed>(r.wallAt||0))r.cleanTurn=(r.cleanTurn||0)+Math.abs(r.steering)*dt;
  if(Math.abs(steer)<.1&&(r.cleanTurn||0)>.6){r.charge=clamp(r.charge+6,0,100);r.cleanTurn=0;}
  r.lean+=(r.steering*steerPower*clamp(v/16,.06,.66)-r.lean)*Math.min(1,dt*7);
  r.steerer+=(r.steering*.35-r.steerer)*Math.min(1,dt*8);
  const bump=!!input.bump;
  if(bump&&!r.lastBump&&r.bumpUntil<=g.elapsed){
    r.bumpUntil=g.elapsed+1.15;
    const target=g.riders.find(p=>p!==r&&distance(p,r)<(r.pulseUntil>g.elapsed?8:3.4));
    if(target&&target.shield<=g.elapsed){
      r.pulseUntil=0;
      const hadParcel=g.parcel.holder===target.id;
      event(g,"bump",r,{target:target.id});
      if(!target.crash&&target.recoverUntil<=g.elapsed)startCrash(g,target,r,Math.max(7,Math.abs(r.speed-target.speed)),true);
      if(hadParcel)pickup(g,r);
    }
  }
  r.lastBump=bump;
}
export function stepGame(g, inputById={}, dt=1/30) {
  if(g.ended)return;
  dt=clamp(dt,0,.05);
  if(dt>1/60+.00001&&g.riders.some(r=>!r.bot&&Math.abs(r.speed)>32)){stepGame(g,inputById,dt/2);stepGame(g,inputById,dt/2);return;}
  g.elapsed+=dt;
  if(g.countdown&&g.elapsed<g.countdown){updateTraffic(g,dt);return;}
  g.raceClock+=dt;
  if(g.options.mode!=="free"){
    g.timeLeft-=dt;
    for(const r of g.riders){
      if(r.finishedAt!=null)continue;
      if(r.crash)r.timeCredit+=dt;else if(!r.expired)r.activeTime+=dt;
      if(g.timeLeft+r.timeCredit<=0){r.expired=true;r.speed=0;dropParcel(g,r);}
    }
  }
  updateTraffic(g,dt);
  for(const r of g.riders)moveRider(g,r,r.bot?(r.finishedAt!=null?EMPTY_INPUT:botInput(g,r)):(inputById[r.id]||EMPTY_INPUT),dt);
  const touched=new Set(),velocities=new Map(g.riders.map(r=>[r.id,{speed:r.speed,yaw:r.yaw}]));
  // Spatial bins avoid scanning every car for every rider each simulation tick.
  const buckets=new Map(),cell=12;
  for(const other of [...g.traffic,...g.riders]){
    const key=Math.floor(other.x/cell)+","+Math.floor(other.z/cell);
    if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(other);
  }
  for(const r of g.riders) {
    if(r.expired||r.finishedAt!=null)continue;
    const cx=Math.floor(r.x/cell),cz=Math.floor(r.z/cell),closeNow=new Set();r.encounters ||= Object.create(null);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const other of buckets.get((cx+a)+","+(cz+b))||[]){
      if(other===r||other.finishedAt!=null)continue;
      const dx=r.x-other.x,dz=r.z-other.z,d=Math.hypot(dx,dz);
      let hit=false;
      if(other.kind){
        const [w,l]=TRAFFIC_DIM[other.kind],c=Math.cos(other.yaw),s=Math.sin(other.yaw);
        const lx=dx*c-dz*s,lz=dx*s+dz*c;
        hit=Math.abs(lx)<w/2+.47&&Math.abs(lz)<l/2+.65;
      }else hit=d<1.25;
      if(hit){
        if(other.kind){closeNow.add(other.id);r.encounters[other.id]={hit:true,last:g.elapsed};}
        if(!other.kind&&d>.01&&g.countdown&&g.elapsed<g.countdown+3){
          // Soft separation on launch, without triggering crashes or meme dialogue.
          const push=(1.35-d)*.55,px=r.x+dx/d*push,pz=r.z+dz/d*push;
          if(isRoad(px,pz,g.options.city)){r.x=px;r.z=pz;}
          r.speed=Math.min(r.speed,(other.speed||0)+1);
        }
        const key=r.id+"|"+other.id;touched.add(key);
        if(!g.contacts.has(key)&&!r.crash&&r.recoverUntil<=g.elapsed&&r.shield<=g.elapsed){
          const v=velocities.get(r.id)||r,w=velocities.get(other.id)||other;
          const vx=-Math.sin(v.yaw)*v.speed+Math.sin(w.yaw)*(w.speed||0),vz=-Math.cos(v.yaw)*v.speed+Math.cos(w.yaw)*(w.speed||0);
          const approach=d>.05?Math.max(0,-(dx*vx+dz*vz)/d):Math.hypot(vx,vz);
          startCrash(g,r,other,approach);
          if(!r.crash&&d>.05){
            // Relieve overlapping shapes rather than allowing riders to tunnel through traffic.
            const px=r.x+dx/d*.38,pz=r.z+dz/d*.38;
            if(isRoad(px,pz,g.options.city)){r.x=px;r.z=pz;}
          }
        }
      }else if(other.kind&&d<5.3&&Math.abs(r.speed)>11&&!r.crash){
        closeNow.add(other.id);
        if(!r.encounters[other.id])r.encounters[other.id]={hit:false,last:g.elapsed};
        r.encounters[other.id].last=g.elapsed;
      }
    }
    for(const [id,enc] of Object.entries(r.encounters)){
      if(closeNow.has(id))continue;
      delete r.encounters[id];
      if(!enc.hit&&!r.crash&&!r.bot&&Math.abs(r.speed)>10&&g.elapsed-(r.lastNearMiss||-10)>.7){
        r.lastNearMiss=g.elapsed;r.nearMisses++;r.streak++;r.bestStreak=Math.max(r.bestStreak,r.streak);
        r.charge=clamp(r.charge+9,0,100);r.earnings+=Math.min(5,r.streak);
        event(g,"near",r,{streak:r.streak,amount:Math.min(5,r.streak)});
      }
    }
    if(!r.crash&&!r.bot&&g.elapsed>(r.hazardAt||0)&&Math.abs(r.speed)>10)for(const h of g.hazards){
      const dx=r.x-h.x,dz=r.z-h.z,lx=dx*Math.cos(h.yaw)-dz*Math.sin(h.yaw),lz=dx*Math.sin(h.yaw)+dz*Math.cos(h.yaw);
      if(Math.abs(lx)<h.width/2&&Math.abs(lz)<.85){r.speed*=1-.24/bikePerformance(r.bike,g.equalBikes).grip;r.shakeAt=g.elapsed;r.hazardAt=g.elapsed+1.5;event(g,"hazard",r,{kind:h.kind});break;}
    }
    if(r.crash)continue;
    for(const item of g.items){
      if(item.next<=g.elapsed&&distance(r,item)<1.8){
        item.next=g.elapsed+13;
        if(item.type==="coin"){item.next=g.elapsed+45;r.earnings+=5;event(g,"coin",r,{amount:5});continue;}
        if(item.type==="boost"){r.charge=100;if(r.bot)r.boost=g.elapsed+4;}
        else if(item.type==="shield")r.shield=g.elapsed+6;
        else if(item.type==="slick")r.slickUntil=g.elapsed+4;
        else if(item.type==="pulse")r.pulseUntil=g.elapsed+12;
        event(g,"power",r,{kind:item.type});
      }
    }
    if(g.options.mode!=="free"&&g.options.mode!=="rush"&&!g.parcel.holder&&g.elapsed>=g.parcel.unlock&&distance(r,g.parcel)<3) {
      pickup(g,r);
    }
  }
  g.contacts=touched;
  if(g.options.mode==="rush"){
    for(const r of g.riders){
      if(r.expired||r.crash||r.finishedAt!=null)continue;
      const job=currentRushJob(g,r);if(!job)continue;
      if(!r.carrying&&distance(r,job.pickup)<6){
        r.carrying=true;r.charge=clamp(r.charge+15,0,100);r.earnings+=5;event(g,"pickup",r,{bonus:0,job:r.rushStage+1});
      }else if(r.carrying&&distance(r,job.drop)<6){
        r.carrying=false;r.rushStage++;r.deliveries++;r.earnings+=40;r.charge=clamp(r.charge+25,0,100);r.timeCredit+=10;
        r.route=[];r.goalKey="";event(g,"delivery",r,{bonus:10,job:r.deliveries,total:g.route.jobs.length});
        if(r.rushStage>=g.route.jobs.length){r.finishedAt=g.elapsed;r.speed=0;event(g,"finish",r,{job:r.deliveries});}
      }
    }
    const humans=g.riders.filter(r=>!r.bot);
    if((humans.length?humans:g.riders).every(r=>r.expired||r.finishedAt!=null)){
      g.ended=true;g.winner=rankingFor(g)[0]?.id||null;
    }
    return;
  }
  const holder=g.riders.find(r=>r.id===g.parcel.holder);
  if(holder){
    g.parcel.x=holder.x;g.parcel.z=holder.z;holder.held+=dt;
    if(g.options.mode==="race"&&!holder.crash&&distance(holder,g.route.drop)<3.8){holder.deliveries++;holder.earnings+=60;holder.charge=clamp(holder.charge+25,0,100);holder.timeCredit+=10;g.ended=true;g.winner=holder.id;event(g,"win",holder,{bonus:10});}
  }
  if(g.options.mode!=="free"&&g.riders.every(r=>r.expired)&&!g.ended){
    g.ended=true;
    if(g.options.mode==="hold")g.winner=[...g.riders].sort((a,b)=>b.held-a.held)[0]?.id||null;
    else g.winner=null;
  }
}
export function rankingFor(g){
 if(g.options.mode==="rush")return g.riders.map(r=>{
  const job=currentRushJob(g,r),target=job?(r.carrying?job.drop:job.pickup):r;
  const d=Math.round(distance(r,target)+(r.carrying||!job?0:distance(job.pickup,job.drop)));
  return {...r,remaining:d,score:r.finishedAt!=null?-1e8+r.finishedAt:-r.deliveries*100000+(r.carrying?-30000:0)+d+(r.expired?1e7:0)};
 }).sort((a,b)=>a.score-b.score);
 const c=getCity(g.options.city),target=g.parcel;
 const t=toLogical(c,target.x,target.z),drop=toLogical(c,g.route.drop.x,g.route.drop.z),toDrop=Math.abs(t.x-drop.x)+Math.abs(t.z-drop.z);
 return g.riders.map(r=>{
   const p=toLogical(c,r.x,r.z),d=r.id===g.parcel.holder?Math.abs(p.x-drop.x)+Math.abs(p.z-drop.z):Math.abs(p.x-t.x)+Math.abs(p.z-t.z)+toDrop;
   return {...r,remaining:Math.round(d),score:g.options.mode==="hold"?-r.held:(r.id===g.winner?-2e6:r.id===g.parcel.holder?-1e6:0)+d+(r.expired?3e6:0)};
 }).sort((a,b)=>a.score-b.score);
}
export function snapshot(g,viewer=null){
  const own=viewer&&g.riders.find(r=>r.id===viewer);
  const traffic=own&&g.options.city!=="classic"?g.traffic.filter(v=>Math.abs(v.x-own.x)<240&&Math.abs(v.z-own.z)<240):g.traffic;
  return {options:g.options,route:g.route,equalBikes:!!g.equalBikes,riders:g.riders.map(({route,goalKey,lastBump,lastBoost,botCheckAt,botCheckPos,encounters,...r})=>({...r})),
    elapsed:g.elapsed,countdown:Math.max(g.countdown||0,own?.launchUntil||0),timeLeft:Math.max(0,g.timeLeft+(own?.timeCredit||0)),raceClock:g.raceClock,ranking:rankingFor(g).map(r=>({id:r.id,remaining:r.remaining})),parcel:{...g.parcel},traffic:traffic.map(t=>({...t})),trafficTotal:g.traffic.length,
    items:g.items.map(i=>({...i})),events:g.events.map(e=>({...e})),ended:g.ended,winner:g.winner};
}
