import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {io} from "socket.io-client";

const event=(socket,name)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.off(name,handler);reject(new Error("Timed out waiting for "+name));},5000);const handler=value=>{clearTimeout(timer);resolve(value)};socket.once(name,handler)});
const emit=(s,k,v)=>new Promise((resolve,reject)=>s.timeout(4000).emit(k,v,(err,result)=>err?reject(err):resolve(result)));
test("private room, two riders, shared start and authoritative movement",async()=>{
 const port=31000+Math.floor(Math.random()*10000),url="http://127.0.0.1:"+port;
 const child=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:String(port)},stdio:["ignore","pipe","pipe"]});
 let a,b;
 try {
 await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error("server start timeout")),5000);child.stdout.on("data",data=>{if(String(data).includes("running")){clearTimeout(t);res()}});child.once("exit",()=>{clearTimeout(t);rej(new Error("server exited"))})});
 a=io(url);b=io(url);
 await Promise.all([event(a,"connect"),event(b,"connect")]);
 const bad=await emit(a,"create",{profile:{name:" "},options:{}});assert.ok(bad.error);
 const create=await emit(a,"create",{profile:{name:"Ali"},options:{mode:"free",traffic:false,bots:0}});
 const join=await emit(b,"join",{code:create.room.code,profile:{name:"Bilal"}});
 assert.equal(join.room.players.length,2);
 const startA=event(a,"race-start"),startB=event(b,"race-start");
 a.emit("start");const [s1,s2]=await Promise.all([startA,startB]);assert.deepEqual(s1.riders,s2.riders);
 let current;
 for(let i=0;i<45;i++){a.emit("input",{forward:true});current=await event(b,"state");}
 assert.ok(current.riders.find(r=>r.id===a.id).speed>5);
 assert.ok(current.riders.find(r=>r.id===a.id).z<s1.riders.find(r=>r.id===a.id).z);
 }finally{a?.disconnect();b?.disconnect();child.kill();}
});
