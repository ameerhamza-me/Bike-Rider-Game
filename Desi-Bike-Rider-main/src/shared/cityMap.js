// Original city layout. Navigation, AI, rendering and collision all share this map.
export const X_ROADS = [-420,-352,-294,-228,-171,-112,-54,0,52,111,172,229,294,354,420];
export const Z_ROADS = [-420,-357,-292,-230,-173,-115,-58,0,56,114,173,230,292,355,420];
export const LIMIT = 440;
export const roadHalf = index => index===7?9.1:index%3===1?8.0:6.1;
export const roadNameX = ["West Bypass","Riverside Avenue","Mill Street","Riverside Way","Mill Lane","West Market Road","Garden Street","Central Avenue","Bakery Lane","East Link Road","Station Street","Ring Boulevard","Industrial Way","Airport Road","East Bypass"];
export const roadNameZ = ["North Bypass","University Road","Hill View","North Ring Road","College Lane","Clocktower Road","Café Street","Bazaar Avenue","Palm Lane","Metro Road","Canal Street","South Link Road","Workshop Road","River Road","South Bypass"];
// New original regional city networks. The legacy compact map remains selectable.
const city=(id,name,x,z,warp,seed,accent,landmark)=>({id,name,x,z,warp,seed,accent,landmark,limit:Math.max(...x.map(Math.abs),...z.map(Math.abs))+24});
const laX=[-1680,-1520,-1370,-1200,-1040,-890,-735,-580,-420,-255,0,175,350,520,685,850,1010,1180,1340,1510,1680];
const laZ=[-1680,-1500,-1325,-1160,-1000,-840,-690,-545,-390,-215,0,170,315,490,655,810,990,1150,1320,1495,1680];
const kaX=[-1790,-1640,-1490,-1345,-1180,-1020,-840,-665,-490,-280,0,150,310,460,625,820,1000,1180,1360,1535,1710];
const kaZ=[-1610,-1450,-1295,-1140,-965,-795,-620,-450,-285,-130,0,160,335,505,680,860,1040,1215,1390,1575,1750];
const isX=[-1660,-1485,-1310,-1135,-960,-785,-610,-435,-260,-130,0,160,330,500,670,840,1010,1180,1350,1520,1690];
const isZ=[-1720,-1540,-1360,-1180,-1000,-820,-640,-460,-280,-140,0,180,360,540,720,900,1080,1260,1440,1620,1800];
export const CITIES=[
  city("lahore","Lahore · Heritage streets",laX,laZ,[34,220,25,260],721,"#b66942","Heritage Gate"),
  city("karachi","Karachi · Harbour avenues",kaX,kaZ,[48,255,35,310],991,"#428f9f","Harbour Terminal"),
  city("islamabad","Islamabad · Green boulevards",isX,isZ,[23,300,39,310],1120,"#7e9a61","Hill View Pavilion"),
  {id:"classic",name:"Classic · Compact city",x:X_ROADS,z:Z_ROADS,limit:LIMIT,warp:[0,1,0,1],seed:0,accent:"#e4b879",landmark:"Bazaar"}
];
export const getCity=id=>CITIES.find(c=>c.id===id)||CITIES.at(-1);
export function streetHalf(c,axis,i){
  if(c.id==="classic")return roadHalf(i);
  const road=(axis==="x"?c.x:c.z)[i];
  return road===0?13:i%5===0?11:i%3===0?9:7.2;
}
export function toWorld(c,x,z){const [a,b,d,e]=c.warp;return {x:x+a*Math.sin(z/b),z:z+d*Math.sin(x/e)};}
export function toLogical(c,x,z){
  if(c.id==="classic")return {x,z};
  const [a,b,d,e]=c.warp;let lx=x,lz=z;
  for(let i=0;i<6;i++){lx=x-a*Math.sin(lz/b);lz=z-d*Math.sin(lx/e);}
  return {x:lx,z:lz};
}
export function worldYaw(c,x,z,dx,dz){
  const a=toWorld(c,x,z),b=toWorld(c,x+dx,z+dz);return Math.atan2(a.x-b.x,a.z-b.z);
}
export function hasSignal(c,i,j){return c.id!=="classic"&&(i+j)%2===0&&(streetHalf(c,"x",i)>=9||streetHalf(c,"z",j)>=9||c.x[i]===0||c.z[j]===0);}
export function signalState(i,j,elapsed,axis){
  const t=(elapsed+(i*7+j*5)%25)%34;
  const phase=axis==="x"?t:(t+17)%34;
  return phase<13?"green":phase<15?"amber":"red";
}
// Find the next signal on the street the vehicle is following.
export function signalAhead(c,x,z,yaw,elapsed,range=135){
  if(c.id==="classic")return null;
  const p=toLogical(c,x,z),a=toLogical(c,x-Math.sin(yaw)*3,z-Math.cos(yaw)*3);
  const dx=a.x-p.x,dz=a.z-p.z,axis=Math.abs(dz)>Math.abs(dx)?"x":"z";
  const fixed=axis==="x"?c.x:c.z,along=axis==="x"?c.z:c.x;
  const f=closestIndex(fixed,axis==="x"?p.x:p.z);
  if(Math.abs((axis==="x"?p.x:p.z)-fixed[f])>streetHalf(c,axis,f)+.5)return null;
  const v=axis==="x"?p.z:p.x,dir=Math.sign(axis==="x"?dz:dx)||1;
  let best=null;
  for(let k=0;k<along.length;k++){
    const d=(along[k]-v)*dir;if(d<=0||d>range+22)continue;
    const i=axis==="x"?f:k,j=axis==="x"?k:f;
    if(!hasSignal(c,i,j))continue;
    const stop=streetHalf(c,axis==="x"?"z":"x",k)+1.8;
    if(d<stop||best&&d>=best.distance+best.stop)continue;
    best={i,j,axis,state:signalState(i,j,elapsed,axis),distance:d-stop,stop};
  }
  return best&&best.distance<=range?best:null;
}
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const closestIndex=(list,n)=>list.reduce((best,v,i)=>Math.abs(v-n)<Math.abs(list[best]-n)?i:best,0);
export function isRoad(x,z,cityId="classic"){
  const c=typeof cityId==="object"?cityId:getCity(cityId);
  if(c.id!=="classic"){
    const p=toLogical(c,x,z),i=closestIndex(c.x,p.x),j=closestIndex(c.z,p.z);
    return p.x>=c.x[0]-20&&p.x<=c.x.at(-1)+20&&p.z>=c.z[0]-20&&p.z<=c.z.at(-1)+20&&
      (Math.abs(p.x-c.x[i])<=streetHalf(c,"x",i)-.4||Math.abs(p.z-c.z[j])<=streetHalf(c,"z",j)-.4);
  }
  return Math.abs(x)<=LIMIT && Math.abs(z)<=LIMIT &&
    (X_ROADS.some((v,i)=>Math.abs(x-v)<=roadHalf(i)-.33) || Z_ROADS.some((v,i)=>Math.abs(z-v)<=roadHalf(i)-.33));
}
// Shared street-facing building dimensions, used by both the renderer and physics.
// The dimensions are deterministic for each block, independent of facade decoration.
function blockRandom(seed){let n=seed>>>0;return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;};}
export function classicBuildingSize(i,j,k,w,d,industrial){
  const rand=blockRandom(i*997+j*79+572+k*179);
  return {width:w*(.37+rand()*.095),depth:industrial?d*.83:d*(.37+rand()*.09)};
}
export function metroBuildingWidth(c,i,j,k){return 15+blockRandom(c.seed+i*3977+j*887+k*179)()*2;}
const buildingCache=new Map();
function streetBuildings(c,i,j){
  const key=c.id+":"+i+":"+j;
  if(buildingCache.has(key))return buildingCache.get(key);
  const out=[];buildingCache.set(key,out);
  if(i<0||j<0||i>=c.x.length-1||j>=c.z.length-1)return out;
  if(c.id==="classic"){
    const n=(i*13+j*7)%13;if(n===0||n===7)return out;
    const ax=c.x[i]+streetHalf(c,"x",i)+2.65,bx=c.x[i+1]-streetHalf(c,"x",i+1)-2.65,
      az=c.z[j]+streetHalf(c,"z",j)+2.65,bz=c.z[j+1]-streetHalf(c,"z",j+1)-2.65;
    const x=(ax+bx)/2,z=(az+bz)/2,w=bx-ax,d=bz-az,industrial=Math.abs(x)>290&&z>100;
    for(let k=0;k<(industrial?2:4);k++){
      const {width,depth}=classicBuildingSize(i,j,k,w,d,industrial);
      out.push({x:x+(k%2===0?-1:1)*w*.25,z:industrial?z:z+(k<2?-1:1)*d*.25,width,depth,yaw:0});
    }
  }else{
    const centerTown=Math.abs(i-10)+Math.abs(j-10)<5,special=(i===11&&j===8)||(i===8&&j===11);
    if(special||!centerTown&&((i*3+j*7+c.seed)%11===0||c.id==="islamabad"&&(i+j)%5===0))return out;
    const ax=c.x[i]+streetHalf(c,"x",i)+3.2,bx=c.x[i+1]-streetHalf(c,"x",i+1)-3.2,
      az=c.z[j]+streetHalf(c,"z",j)+3.2,bz=c.z[j+1]-streetHalf(c,"z",j+1)-3.2;
    let idx=0;const depth=17;
    function add(lx,lz,alongX){
      const p=toWorld(c,lx,lz),q=alongX?toWorld(c,lx+1,lz):toWorld(c,lx,lz+1);
      const yaw=alongX?-Math.atan2(q.z-p.z,q.x-p.x):Math.atan2(q.x-p.x,q.z-p.z)+Math.PI/2;
      out.push({...p,yaw,width:metroBuildingWidth(c,i,j,idx++),depth});
    }
    for(const side of [-1,1]){
      for(let u=ax+15;u<bx-14;u+=20)add(u,side<0?az+depth/2:bz-depth/2,true);
      for(let v=az+depth+12;v<bz-depth-8;v+=21)add(side<0?ax+depth/2:bx-depth/2,v,false);
    }
  }
  return out;
}
// Collision with actual street-facing building bodies, not with pavements.
// .35 is a small bike collision radius; decorative props are not solid walls.
export function buildingAt(x,z,cityId="classic"){
  const c=typeof cityId==="object"?cityId:getCity(cityId),p=toLogical(c,x,z);
  let i=closestIndex(c.x,p.x),j=closestIndex(c.z,p.z);
  if(p.x<c.x[i])i--;if(p.z<c.z[j])j--;
  for(const b of streetBuildings(c,i,j)){
    const dx=x-b.x,dz=z-b.z,cos=Math.cos(b.yaw),sin=Math.sin(b.yaw);
    if(Math.abs(dx*cos-dz*sin)<=b.width/2+.35&&Math.abs(dx*sin+dz*cos)<=b.depth/2+.35)return true;
  }
  return false;
}
// A curb guide is a projection onto the nearest traversable street, in logical
// space so the same behavior works on curved regional roads and the classic grid.
export function curbGuide(x,z,yaw,cityId="classic",reverse=false){
  const c=typeof cityId==="object"?cityId:getCity(cityId),p=toLogical(c,x,z);
  const i=closestIndex(c.x,p.x),j=closestIndex(c.z,p.z),margin=c.id==="classic"?.5:.6;
  const hx=streetHalf(c,"x",i)-margin,hz=streetHalf(c,"z",j)-margin;
  const minX=c.id==="classic"?-LIMIT:c.x[0]-19,maxX=c.id==="classic"?LIMIT:c.x.at(-1)+19;
  const minZ=c.id==="classic"?-LIMIT:c.z[0]-19,maxZ=c.id==="classic"?LIMIT:c.z.at(-1)+19;
  const a={x:clamp(p.x,c.x[i]-hx,c.x[i]+hx),z:clamp(p.z,minZ,maxZ)};
  const b={x:clamp(p.x,minX,maxX),z:clamp(p.z,c.z[j]-hz,c.z[j]+hz)};
  const heading=reverse?yaw+Math.PI:yaw;
  const choices=[];
  for(const [q,axis] of [[a,"x"],[b,"z"]]){
    const w=toWorld(c,q.x,q.z);
    for(const sign of [-1,1]){
      const angle=worldYaw(c,q.x,q.z,axis==="z"?sign:0,axis==="x"?sign:0);
      const tx=-Math.sin(angle),tz=-Math.cos(angle);
      if(!isRoad(w.x+tx*2,w.z+tz*2,c))continue;
      const delta=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));
      const cost=Math.hypot(w.x-x,w.z-z)+Math.abs(delta)*.85;
      choices.push({...w,yaw:reverse?angle+Math.PI:angle,cost});
    }
  }
  choices.sort((a,b)=>a.cost-b.cost);
  return choices[0]||{...toWorld(c,a.x,a.z),yaw};
}
export const streetSegments=(axis)=>{
  const roads=axis==="x"?Z_ROADS:X_ROADS;
  const starts=[-LIMIT,...roads], ends=[...roads,LIMIT];
  return starts.map((v,i)=>[v+(i?roadHalf(i-1)+.5:0),ends[i]-(i<roads.length?roadHalf(i)+.5:0)]).filter(([a,b])=>b-a>2);
};
function snapChoices(p){
  const xi=closestIndex(X_ROADS,p.x),zi=closestIndex(Z_ROADS,p.z);
  const sx={x:X_ROADS[xi],z:clamp(p.z,-LIMIT,LIMIT)},sz={x:clamp(p.x,-LIMIT,LIMIT),z:Z_ROADS[zi]};
  const xOn=Math.abs(p.x-sx.x)<=roadHalf(xi)+.5,zOn=Math.abs(p.z-sz.z)<=roadHalf(zi)+.5;
  const result=[];
  if(xOn||!zOn&&distance(p,sx)<=distance(p,sz)){
    for(let j=0;j<Z_ROADS.length;j++)result.push({snap:sx,i:xi,j,axis:"x",cost:Math.abs(sx.z-Z_ROADS[j])+distance(p,sx)});
  }
  if(zOn||!xOn&&distance(p,sz)<distance(p,sx)){
    for(let i=0;i<X_ROADS.length;i++)result.push({snap:sz,i,j:zi,axis:"z",cost:Math.abs(sz.x-X_ROADS[i])+distance(p,sz)});
  }
  return result;
}
const center=(i,j)=>({x:X_ROADS[i],z:Z_ROADS[j]});
function compact(pts){
  const out=[];
  for(const p of pts){
    if(out.length&&distance(p,out.at(-1))<.05)continue;
    if(out.length>=2){
      const a=out.at(-2),b=out.at(-1),dx1=b.x-a.x,dz1=b.z-a.z,dx2=p.x-b.x,dz2=p.z-b.z;
      if(Math.abs(dx1*dz2-dz1*dx2)<.04 && dx1*dx2+dz1*dz2>=0){out[out.length-1]={x:p.x,z:p.z};continue;}
    }
    out.push({x:p.x,z:p.z});
  }
  return out;
}
// Shortest legal grid path. Check all possible street-entry intersections, then connect
// the two intersections along original city streets, preserving the route through corners.
function classicRoadPath(from,to){
  if(!from||!to)return [];
  if(distance(from,to)<.5)return [{x:from.x,z:from.z},{x:to.x,z:to.z}];
  const starts=snapChoices(from),ends=snapChoices(to);
  let best=null,bestCost=Infinity;
  const consider=(path,cost)=>{
    if(cost<bestCost-.001){bestCost=cost;best=path;}
  };
  for(const s of starts)for(const e of ends){
    // Same street: a direct route is shorter than a detour to an intersection.
    if(s.axis===e.axis && (s.axis==="x"?s.i===e.i:s.j===e.j)){
      const direct=[from,s.snap,e.snap,to];
      consider(direct,distance(from,s.snap)+distance(s.snap,e.snap)+distance(e.snap,to));
    }
    const a=center(s.i,s.j),b=center(e.i,e.j);
    const cost=s.cost+Math.abs(a.x-b.x)+Math.abs(a.z-b.z)+e.cost;
    // The corner that uses the fewest initial turns is chosen for equal cost.
    const c=s.axis==="x"?{x:a.x,z:b.z}:{x:b.x,z:a.z};
    consider([from,s.snap,a,c,b,e.snap,to],cost);
  }
  return compact(best||[from,to]);
}
// For the larger maps, use the legal underlying grid and sample its curved world geometry.
export function findRoadPath(from,to,cityId="classic"){
  const c=typeof cityId==="object"?cityId:getCity(cityId);
  if(c.id==="classic")return classicRoadPath(from,to);
  if(!from||!to)return [];
  const a=toLogical(c,from.x,from.z),b=toLogical(c,to.x,to.z);
  const entries=p=>{
    const i=closestIndex(c.x,p.x),j=closestIndex(c.z,p.z),xs=Math.abs(p.x-c.x[i]),zs=Math.abs(p.z-c.z[j]),out=[];
    if(xs<=streetHalf(c,"x",i)||xs<=zs){const snap={x:c.x[i],z:p.z};for(let k=0;k<c.z.length;k++)out.push({axis:"x",i,j:k,snap,dist:xs+Math.abs(p.z-c.z[k])});}
    if(zs<=streetHalf(c,"z",j)||zs<xs){const snap={x:p.x,z:c.z[j]};for(let k=0;k<c.x.length;k++)out.push({axis:"z",i:k,j,snap,dist:zs+Math.abs(p.x-c.x[k])});}
    return out;
  };
  let cost=Infinity,best;
  const consider=(pts,n)=>{if(n<cost-.001){best=pts;cost=n;}};
  for(const s of entries(a))for(const e of entries(b)){
    if(s.axis===e.axis&&(s.axis==="x"?s.i===e.i:s.j===e.j))
      consider([a,s.snap,e.snap,b],distance(a,s.snap)+distance(s.snap,e.snap)+distance(e.snap,b));
    const p={x:c.x[s.i],z:c.z[s.j]},q={x:c.x[e.i],z:c.z[e.j]},turn=s.axis==="x"?{x:p.x,z:q.z}:{x:q.x,z:p.z};
    consider([a,s.snap,p,turn,q,e.snap,b],s.dist+Math.abs(p.x-q.x)+Math.abs(p.z-q.z)+e.dist);
  }
  const flat=compact(best||[a,b]),out=[];
  for(let i=0;i<flat.length-1;i++){
    const u=flat[i],v=flat[i+1],n=Math.max(1,Math.ceil(distance(u,v)/14));
    for(let j=0;j<n;j++){const t=j/n;out.push(toWorld(c,u.x+(v.x-u.x)*t,u.z+(v.z-u.z)*t));}
  }
  out.push({x:to.x,z:to.z});if(out.length)out[0]={x:from.x,z:from.z};return out;
}
export function navigationFor(g,id){
  const rider=g?.riders?.find(r=>r.id===id);
  if(!rider||g.options.mode==="free"||g.ended)return null;
  const rush=g.options.mode==="rush",job=rush?g.route.jobs?.[rider.rushStage]:null;
  if(rush&&!job)return null;
  const carrying=rush?rider.carrying:g.parcel.holder===id;
  if(carrying&&g.options.mode==="hold")return {stage:"hold",title:"Keep the parcel",instruction:"Keep moving · avoid rivals",turn:"hold",distance:0,remaining:0,points:[]};
  const rival=g.riders.find(r=>r.id===g.parcel.holder);
  const target=rush?(carrying?job.drop:job.pickup):carrying?g.route.drop:rival||g.parcel;
  const stage=carrying?"drop":!rush&&rival?"chase":"pickup";
  const title=rush?(carrying?"Deliver to "+job.dropName:"Pick up at "+job.pickupName):carrying?"Deliver to "+g.route.dropName:rival?"Catch "+rival.name:"Pick up at "+g.route.pickupName;
  const points=findRoadPath(rider,target,g.options.city);
  let remaining=0;
  for(let i=1;i<points.length;i++)remaining+=distance(points[i-1],points[i]);
  // Skip the tiny lateral connection from the player's lane to the street centre.
  let index=1;
  while(index<points.length-1&&distance(rider,points[index])<9)index++;
  const next=points[index]||target;
  const vector={x:next.x-rider.x,z:next.z-rider.z};
  const angle=Math.atan2(Math.sin(Math.atan2(-vector.x,-vector.z)-rider.yaw),Math.cos(Math.atan2(-vector.x,-vector.z)-rider.yaw));
  let turn="straight",instruction="Continue straight";
  let nextDistance=Math.round(distance(rider,next));
  if(remaining<7){turn="arrive";instruction=stage==="pickup"?"Collect parcel here":stage==="drop"?"Deliver here":"Bump rival to steal parcel";}
  else if(Math.abs(angle)>2.25){turn="around";instruction="Turn around";nextDistance=0;}
  else if(angle>.65){turn="left";instruction="Turn left";nextDistance=0;}
  else if(angle<-.65){turn="right";instruction="Turn right";nextDistance=0;}
  else {
    let cumulative=0,found=false;
    for(let i=1;i<points.length-1;i++){
      const a=points[i-1],b=points[i],c=points[i+1];
      cumulative+=distance(a,b);
      if(distance(a,b)<4||distance(b,c)<4)continue;
      const ax=b.x-a.x,az=b.z-a.z,bx=c.x-b.x,bz=c.z-b.z;
      const cross=az*bx-ax*bz,dot=ax*bx+az*bz;
      if(Math.abs(cross)>Math.abs(dot)*.85){turn=cross>0?"left":"right";nextDistance=Math.round(cumulative);instruction=(turn==="left"?"Turn left":"Turn right")+" in "+nextDistance+" m";found=true;break;}
    }
    if(!found){nextDistance=Math.round(remaining);instruction="Continue straight";}
  }
  return {stage,title,instruction,turn,distance:nextDistance,remaining:Math.round(remaining),points,target:{x:target.x,z:target.z}};
}
