import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {io} from "socket.io-client";
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function next(s,event,check=()=>true,ms=6000){
 return new Promise((resolve,reject)=>{
  const clean=()=>{clearTimeout(timeout);s.off(event,on)};
  const on=x=>{if(check(x)){clean();resolve(x)}};
  const timeout=setTimeout(()=>{clean();reject(new Error("Timed out: "+event))},ms);
  s.on(event,on);
 });
}
function request(s,event,data){
 return new Promise((resolve,reject)=>{
  const callback=(err,result)=>err?reject(err):resolve(result);
  if(data===undefined)s.timeout(4500).emit(event,callback);
  else s.timeout(4500).emit(event,data,callback);
 });
}
async function withServer(fn){
 const port=32000+Math.floor(Math.random()*10000),url="http://127.0.0.1:"+port;
 const server=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:String(port)},stdio:["ignore","pipe","pipe"]}),clients=[];
 try{
  await new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(new Error("Server start timeout")),5000);
    server.stdout.on("data",d=>{if(String(d).includes("running")){clearTimeout(t);resolve()}});
    server.once("exit",()=>{clearTimeout(t);reject(new Error("Server exited"))});
  });
  const connect=async()=>{const s=io(url,{transports:["websocket"],reconnection:false});clients.push(s);await next(s,"connect");return s;};
  await fn(connect,url);
 }finally{for(const s of clients)s.disconnect();server.kill();}
}
const match=(s,name,mode="free")=>request(s,"match",{profile:{name,skin:"mint"},mode});
test("public live city: names, late join, 10-rider capacity, overflow, live movement and cleanup",async()=>{
 await withServer(async(connect,url)=>{
  const a=await connect(),b=await connect();
  assert.ok((await match(a," ")).error);
  const one=await match(a,"Ali");assert.equal(one.room.capacity,10);assert.equal(one.room.type,"public");assert.equal(one.game.riders.length,1);
  assert.equal(one.game.traffic.length,343);
  const two=await match(b,"Bilal");assert.equal(two.room.code,one.room.code);assert.equal(two.game.riders.length,2);assert.equal(two.game.riders.find(r=>r.id===b.id).name,"Bilal");
  assert.ok(two.game.riders.every(r=>!r.bot));
  assert.ok((await request(b,"join",{code:one.room.code,profile:{name:"Bilal"}})).error);
  const move=next(b,"state",g=>g.riders.find(r=>r.id===a.id)?.speed>5);
  const drive=setInterval(()=>a.emit("input",{forward:true}),65);
  try{await move;}finally{clearInterval(drive);a.emit("input",{});}
  const other=[];
  for(let n=2;n<10;n++){const c=await connect();other.push(c);const m=await match(c,"Rider "+n);assert.equal(m.room.code,one.room.code);assert.equal(m.game.riders.length,n+1);}
  assert.equal(new Set((await match(a,"Ali")).game.riders.map(r=>r.id)).size,10);
  const extra=await connect(),overflow=await match(extra,"Overflow");assert.notEqual(overflow.room.code,one.room.code);assert.equal(overflow.game.riders.length,1);
  const departed=next(b,"state",g=>g.riders.length===9&&!g.riders.some(r=>r.id===other[0].id));
  other[0].emit("leave");await departed;
  const replacement=await connect(),m=await match(replacement,"Replacement");assert.equal(m.room.code,one.room.code);assert.equal(m.game.riders.length,10);
  for(const c of [a,b,...other,extra,replacement])c.emit("leave");
  for(let i=0;i<20;i++){const h=await (await fetch(url+"/health")).json();if(h.rooms===0)return;await delay(70);}
  assert.fail("Empty rooms were not removed");
 });
});
test("competitive queue: waits for real opponent, cancels countdown on departure, automatically starts, excludes late entrants",async()=>{
 await withServer(async connect=>{
  const a=await connect(),b=await connect(),c=await connect();
  const one=await match(a,"First","race");assert.equal(one.game,undefined);assert.equal(one.room.startsIn,null);
  const hold=await match(c,"Chaser","hold");assert.notEqual(hold.room.code,one.room.code);
  const join=await match(b,"Second","race");assert.equal(join.room.code,one.room.code);assert.ok(join.room.startsIn>0);
  assert.ok((await request(a,"start")).error);
  const waiting=next(a,"lobby",r=>r.players.length===1&&r.startsIn===null);
  b.emit("leave");await waiting;
  const startedA=next(a,"race-start",()=>true,15000),startedB=next(b,"race-start",()=>true,15000);
  await match(b,"Second","race");
  const [g,h]=await Promise.all([startedA,startedB]);assert.equal(g.options.mode,"race");assert.deepEqual(g.riders,h.riders);assert.equal(g.riders.length,2);assert.equal(g.options.bots,0);
  const late=await connect(),nextRace=await match(late,"Late","race");assert.notEqual(nextRace.room.code,one.room.code);assert.equal(nextRace.room.started,false);
 });
});

test("regional public rooms match only the selected city; nearby traffic is synchronized for real players",async()=>{
 await withServer(async connect=>{
  const a=await connect(),b=await connect(),c=await connect();
  const joinCity=(s,name,city)=>request(s,"match",{profile:{name},mode:"free",options:{city}});
  const one=await joinCity(a,"Ali","lahore"),two=await joinCity(b,"Bilal","lahore"),other=await joinCity(c,"Raja","karachi");
  assert.equal(one.room.code,two.room.code);assert.notEqual(other.room.code,one.room.code);
  assert.equal(two.game.options.city,"lahore");assert.equal(other.game.options.city,"karachi");
  assert.equal(two.game.trafficTotal,824);assert.ok(two.game.traffic.length<824);
  const moving=next(b,"state",g=>g.riders.find(r=>r.id===a.id)?.speed>5);
  const interval=setInterval(()=>a.emit("input",{forward:true}),65);
  try {await moving;} finally {clearInterval(interval);a.emit("input",{});}
 });
});
