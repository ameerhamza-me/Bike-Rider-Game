import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes,randomUUID } from "node:crypto";
import { Server } from "socket.io";
import {createCloud,handleCloudHttp} from "./cloud.js";
import {getBike} from "../src/shared/bikes.js";
import {getCity,toWorld,worldYaw} from "../src/shared/cityMap.js";
import { createGame, stepGame, snapshot, sanitizeOptions, SKINS, EMPTY_INPUT, MAX_RIDERS, makeRider, distance, isRoad } from "../src/shared/simulation.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
try{process.loadEnvFile(path.join(root,".env.local"));}catch(e){if(e.code!=="ENOENT")console.warn("Cloud configuration could not be loaded.");}
const cloud=createCloud();
const dev=process.argv.includes("--dev");
let vite;
if(dev){
  const {createServer}=await import("vite");
  vite=await createServer({root,server:{middlewareMode:true},appType:"spa"});
}
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2",".mp3":"audio/mpeg",".wav":"audio/wav",".ogg":"audio/ogg",".m4a":"audio/mp4"};
const server=http.createServer(async(req,res)=>{
  if(await handleCloudHttp(req,res,cloud))return;
  if(req.url==="/health"){res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify({ok:true,rooms:rooms.size}));return;}
  if(dev){vite.middlewares(req,res,()=>{res.statusCode=404;res.end("Not found");});return;}
  try{
    const base=path.join(root,"dist");
    let file=path.resolve(base,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
    if(!file.startsWith(base+path.sep)&&file!==base){res.writeHead(403);res.end();return;}
    try{if(!(await stat(file)).isFile())file=path.join(base,"index.html");}catch{file=path.join(base,"index.html");}
    res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream","Cache-Control":file.endsWith("index.html")?"no-cache":"public,max-age=3600"});
    res.end(await readFile(file));
  }catch{if(!res.headersSent)res.writeHead(500);res.end("Run npm run build before starting.");}
});
const io=new Server(server,{maxHttpBufferSize:16000,perMessageDeflate:{threshold:1024}});
const rooms=new Map(),cloudConnections=new Map();
const retryTimer=setInterval(()=>{cloud.retryPending().catch(()=>{});},15000);retryTimer.unref();
const PRIVATE_CAPACITY=6,PUBLIC_CAPACITY=MAX_RIDERS;
const MAX_ROOMS=200,MAX_ACTIVE_GAMES=Math.min(32,Math.max(1,Number(process.env.MAX_ACTIVE_GAMES)||8));
const COUNTDOWN=8000,INPUT_TIMEOUT=1600;
const activeGames=()=>[...rooms.values()].filter(r=>r.game&&!r.game.ended).length;
const canStart=()=>activeGames()<MAX_ACTIVE_GAMES;
const makeCode=()=>{let code;do{code=randomBytes(3).toString("hex").toUpperCase()}while(rooms.has(code));return code;};
function newRoom(socket,type,options){
  const room={code:makeCode(),type,host:socket.id,players:new Map(),options:sanitizeOptions(options),
    inputs:Object.create(null),inputAt:Object.create(null),identities:new Map(),settlements:new Map(),paused:false,game:null,startsAt:0,lastCountdown:-1};
  rooms.set(room.code,room);return room;
}
function attach(socket,room,data){
  socket.join(room.code);socket.data.room=room.code;
  room.players.set(socket.id,{id:socket.id,...profile(data,socket)});
  if(socket.data.cloudUserId)room.identities.set(socket.id,socket.data.cloudUserId);
}
function startRoom(room){
  room.game=createGame(room.options,[...room.players.values()]);room.game.online=room.type!=="solo";room.game.equalBikes=room.type==="public"&&room.options.mode!=="free";room.paused=false;room.settlements=new Map([...room.identities].map(([id,user])=>[id,{user,race:randomUUID(),done:false}]));
  if(room.type==="public")for(const rider of room.game.riders)rider.recoverUntil=Math.max(rider.recoverUntil,2.5);
  room.inputs=Object.create(null);room.inputAt=Object.create(null);
  if(room.options.mode==="free"&&(room.type==="private"||room.type==="solo")){room.game.countdown=3;for(const r of room.game.riders)r.recoverUntil=5;}
  room.startsAt=0;
  for(const id of room.players.keys())io.to(id).emit("race-start",snapshot(room.game,id));broadcast(room);
}
function refreshQueue(room){
  if(room.type!=="public"||room.game||room.options.mode==="free")return;
  if(room.players.size<2)room.startsAt=0;
  else if(!room.startsAt)room.startsAt=Date.now()+COUNTDOWN;
  if(room.players.size>=PUBLIC_CAPACITY)room.startsAt=Date.now();
  room.lastCountdown=-1;
}
function addPublicRider(room,socket){
  const g=room.game,p=room.players.get(socket.id);
  const c=getCity(g.options.city),r=makeRider(p.id,p.name,p.color,0,false,c.id,p.bike);
  // Find a legal, clear position; late joins should not overlap a bike or traffic.
  const candidates=[];
  for(const center of (c.id==="classic"?[0,52,-54,111,-112,172,-171]:[0,c.x[11],c.x[9],c.x[12],c.x[8]]))for(let z=12;z<=72;z+=4)for(const lane of [-2.2,2.2]){
    if(c.id==="classic"&&z>52)continue;
    const p=toWorld(c,center+lane,z);candidates.push({...p,yaw:worldYaw(c,center+lane,z,0,-1)});
  }
  const obstacle=[...g.riders,...g.traffic];
  const clear=candidates.find(pos=>isRoad(pos.x,pos.z,c.id)&&g.riders.every(q=>distance(pos,q)>3.5)&&g.traffic.every(q=>distance(pos,q)>5));
  const safest=clear||candidates.reduce((best,pos)=>Math.min(...obstacle.map(q=>distance(pos,q)))>Math.min(...obstacle.map(q=>distance(best,q)))?pos:best,candidates[0]);
  r.x=safest.x;r.z=safest.z;r.yaw=safest.yaw;r.launchUntil=g.elapsed+3;r.recoverUntil=g.elapsed+5;
  g.riders.push(r);return r;
}
const profile=(raw={},socket)=>{const a=socket?.data?.cloudAccount;if(a)return {name:a.profile.display_name,color:SKINS.find(s=>s.id===a.settings.skin_id)?.color||SKINS[0].color,bike:getBike(a.settings.bike_id).id};raw=raw&&typeof raw==="object"?raw:{};return {name:String(raw.name||"Rider").trim().slice(0,20)||"Rider",color:SKINS.find(s=>s.id===raw.skin)?.color||SKINS[0].color,bike:getBike(raw.bike).id};};
const validProfile=raw=>typeof raw?.name==="string"&&raw.name.trim().length>=2;
function roomInfo(r){return {code:r.code,type:r.type,host:r.host,players:[...r.players.values()],options:r.options,
  capacity:r.type==="solo"?1:r.type==="public"?PUBLIC_CAPACITY:PRIVATE_CAPACITY,started:!!r.game,
  startsIn:r.startsAt?Math.max(0,Math.ceil((r.startsAt-Date.now())/1000)):null};}
function broadcast(r){io.to(r.code).emit("lobby",roomInfo(r));}
function settleRider(room,id,finished=false){
 const record=room.settlements.get(id),g=room.game,rider=g?.riders.find(r=>r.id===id);
 if(!record||record.done||!rider)return;
 if(!finished&&!rider.earnings&&!rider.deliveries)return;
 record.done=true;
 const ranking=finished?snapshot(g,id).ranking.findIndex(r=>r.id===id)+1:0;
 const payload={p_user:record.user,p_race_id:record.race,p_city:g.options.city,p_mode:g.options.mode,p_deliveries:Math.max(0,Math.floor(rider.deliveries||0)),p_earnings:Math.max(0,Math.floor(rider.earnings||0)),p_duration_ms:Math.max(0,Math.round((g.options.mode==="free"?g.raceClock:rider.activeTime||0)*1000)),p_position:ranking||null};
 cloud.enqueue(payload);
 cloud.settle(payload).then(saved=>io.to(id).emit("cloud-saved",{saved}));
}
function leave(socket){
  const code=socket.data.room,r=rooms.get(code);
  if(!r)return;
  settleRider(r,socket.id,!!r.game?.ended);
  socket.leave(code);socket.data.room=null;r.players.delete(socket.id);r.identities.delete(socket.id);r.settlements.delete(socket.id);delete r.inputs[socket.id];delete r.inputAt[socket.id];
  if(r.game){
    const rider=r.game.riders.find(p=>p.id===socket.id);
    if(rider){if(r.game.parcel.holder===rider.id){r.game.parcel.holder=null;r.game.parcel.x=rider.x;r.game.parcel.z=rider.z;r.game.parcel.unlock=r.game.elapsed+.5;}r.game.riders=r.game.riders.filter(p=>p.id!==rider.id);}
  }
  if(!r.players.size){rooms.delete(code);return;}
  if(r.host===socket.id)r.host=r.players.keys().next().value;
  refreshQueue(r);broadcast(r);
}
io.use(async(socket,next)=>{
 const token=socket.handshake.auth?.token;
 if(!token)return next();
 try{
   if(!cloud.enabled)throw Error("Cloud setup required.");
   const u=await cloud.user(token);
   if(cloudConnections.has(u.id))throw Error("This account already has an active game connection.");
   const account=await cloud.account(u.id);
   if(cloudConnections.has(u.id))throw Error("This account already has an active game connection.");
   socket.data.cloudUserId=u.id;socket.data.cloudAccount=account;
   cloudConnections.set(u.id,socket.id);
   next();
 }catch(e){next(new Error(e.message||"Cloud authentication failed."));}
});
io.on("connection",socket=>{
  socket.on("cloud-solo",(data={},ack=()=>{})=>{
    if(typeof ack!=="function")return;
    if(!socket.data.cloudUserId){ack({error:"Sign in for cloud Solo Ride."});return;}
    if(!canStart()||rooms.size>=MAX_ROOMS){ack({error:"Server is busy."});return;}
    leave(socket);
    const room=newRoom(socket,"solo",data?.options);attach(socket,room,data?.profile);
    startRoom(room);
    ack({room:roomInfo(room),id:socket.id,game:snapshot(room.game,socket.id)});
  });
  socket.on("pause-solo",paused=>{const r=rooms.get(socket.data.room);if(r?.type==="solo"&&r.host===socket.id){r.paused=paused===true;if(r.paused)r.inputs[socket.id]={...EMPTY_INPUT};}});

  socket.on("create", (data={},ack=()=>{})=>{
    if(typeof ack!=="function")ack=()=>{};
    data=data&&typeof data==="object"?data:{};
    if(!validProfile(data.profile)){ack({error:"Enter a rider name first."});return;}
    leave(socket);
    if(rooms.size>=MAX_ROOMS){ack({error:"Server is busy."});return;}
    const room=newRoom(socket,"private",data.options);attach(socket,room,data.profile);
    ack({room:roomInfo(room),id:socket.id});broadcast(room);
  });
  socket.on("join",(data={},ack=()=>{})=>{
    if(typeof ack!=="function")ack=()=>{};
    data=data&&typeof data==="object"?data:{};
    if(!validProfile(data.profile)){ack({error:"Enter a rider name first."});return;}
    const room=rooms.get(String(data.code||"").trim().toUpperCase());
    if(!room||room.type!=="private"){ack({error:"Private room not found."});return;}
    if(room.game||room.players.size>=PRIVATE_CAPACITY){ack({error:"Room is full or race already started."});return;}
    if(socket.data.room===room.code){ack({room:roomInfo(room),id:socket.id});return;}
    leave(socket);attach(socket,room,data.profile);
    ack({room:roomInfo(room),id:socket.id});broadcast(room);
  });
  socket.on("match",(data={},ack=()=>{})=>{
    if(typeof ack!=="function")ack=()=>{};
    if(!validProfile(data?.profile)){ack({error:"Enter a rider name first."});return;}
    const mode=["rush","race","hold","free"].includes(data.mode)?data.mode:"free",city=getCity(data.options?.city).id;
    const existing=rooms.get(socket.data.room);
    if(existing?.type==="public"&&existing.options.mode===mode&&existing.options.city===city&&!existing.game?.ended){
      ack({room:roomInfo(existing),id:socket.id,game:existing.game?snapshot(existing.game,socket.id):null});return;
    }
    leave(socket);
    // Only public rooms in the same mode match; active competitive races never admit late entrants.
    const candidates=[...rooms.values()].filter(r=>r.type==="public"&&r.options.mode===mode&&r.options.city===city&&r.players.size<PUBLIC_CAPACITY&&
      (mode==="free"?r.game&&!r.game.ended:!r.game)).sort((a,b)=>b.players.size-a.players.size);
    let room=candidates[0];
    if(!room){
      if(rooms.size>=MAX_ROOMS||!canStart()){ack({error:"Online server is busy. Try again shortly."});return;}
      room=newRoom(socket,"public",{city,mode,route:"random",traffic:true,night:false,bots:0});
    }
    attach(socket,room,data.profile);
    if(mode==="free"){
      if(!room.game){room.game=createGame(room.options,[]);room.game.online=true;}
      addPublicRider(room,socket);
      if(socket.data.cloudUserId)room.settlements.set(socket.id,{user:socket.data.cloudUserId,race:randomUUID(),done:false});
      ack({room:roomInfo(room),id:socket.id,game:snapshot(room.game,socket.id)});
    }else{
      refreshQueue(room);
      ack({room:roomInfo(room),id:socket.id});
    }
    broadcast(room);
  });
  socket.on("start",(ack=()=>{})=>{
    if(typeof ack!=="function")ack=()=>{};
    const r=rooms.get(socket.data.room);
    if(!r||r.type!=="private"||r.host!==socket.id||r.game){ack({error:"Only the private room host can start."});return;}
    if(!canStart()){ack({error:"Server is busy. Try again shortly."});return;}
    startRoom(r);ack({ok:true});
  });
  socket.on("rematch",(ack=()=>{})=>{const r=rooms.get(socket.data.room);if(!r||r.type!=="private"||r.host!==socket.id||!r.game?.ended){ack({error:"Host can start a rematch after the race."});return;}startRoom(r);ack({ok:true});});
  socket.on("input",(raw={})=>{
    const r=rooms.get(socket.data.room);
    if(!r?.game||!r.players.has(socket.id))return;
    if(!raw||typeof raw!=="object")return;
    const now=Date.now();if(now-(socket.data.lastInput||0)<8)return;socket.data.lastInput=now;
    r.inputAt[socket.id]=now;
    r.inputs[socket.id]=Object.fromEntries(Object.keys(EMPTY_INPUT).map(k=>[k,raw[k]===true]));
  });
  socket.on("leave",()=>leave(socket));
  socket.on("disconnect",()=>{leave(socket);const uid=socket.data.cloudUserId;if(uid&&cloudConnections.get(uid)===socket.id)cloudConnections.delete(uid);});
});
let frame=0;
setInterval(()=>{
  frame++;
  const now=Date.now();
  for(const r of rooms.values()){
    if(!r.game&&r.type==="public"&&r.startsAt){
      if(r.players.size>=2&&now>=r.startsAt&&canStart()){startRoom(r);}
      else{
        const remaining=Math.max(0,Math.ceil((r.startsAt-now)/1000));
        if(remaining!==r.lastCountdown){r.lastCountdown=remaining;broadcast(r);}
      }
    }
    if(r.game&&!r.game.ended&&!r.paused){
      for(const id of Object.keys(r.inputs))if(now-r.inputAt[id]>INPUT_TIMEOUT){delete r.inputs[id];delete r.inputAt[id];}
      stepGame(r.game,r.inputs,1/30);
      if(r.game.ended)for(const id of r.players.keys())settleRider(r,id,true);
      if(frame%3===0||r.game.ended){
        // Send only nearby traffic for each viewer in the large cities. The server still simulates every car.
        for(const id of r.players.keys()){
          const channel=io.to(id),state=snapshot(r.game,id);
          if(r.game.ended)channel.emit("state",state);
          else channel.volatile.emit("state",state);
        }
      }
    }
  }
},1000/30);
const port=Number(process.env.PORT)||3000;
server.listen(port,"0.0.0.0",()=>console.log("DESI RIDER running at http://localhost:"+port));
