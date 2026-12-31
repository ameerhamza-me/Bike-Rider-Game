import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {spawn} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {io} from "socket.io-client";

const uid="11111111-1111-4111-8111-111111111111";
const token="mock-authenticated-token-for-tests";
const secret="sb_secret_test_server_only";
const listen=server=>new Promise(r=>server.listen(0,"127.0.0.1",()=>r(server.address().port)));
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const emit=(s,k,v)=>new Promise((res,rej)=>s.timeout(8000).emit(k,v,(e,d)=>e?rej(e):res(d)));

test("cloud auth, trusted purchase, authoritative Solo settlement, and client reward forgery rejection", {timeout:35000}, async()=>{
 let cash=500,total=500,owned=["classic70","street125","trail150"],recorded=new Map(),secretLeak=false;
 const prefs={bike_id:"classic70",skin_id:"chai",city:"classic",mode:"rush",graphics:"low",traffic:false,night:false};
 const mock=http.createServer(async(req,res)=>{
   let raw="";for await(const c of req)raw+=c;const body=raw?JSON.parse(raw):{};
   const p=new URL(req.url,"http://localhost").pathname;
   const reply=(d,status=200)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(d))};
   if(p.startsWith("/auth/v1/")){
     if(req.headers.apikey===secret)secretLeak=true;
     if(p.endsWith("/token"))return reply({access_token:token,refresh_token:"mock-refresh-token",expires_in:3600,user:{id:uid,email:"qa@example.test"}});
     if(p.endsWith("/user"))return req.headers.authorization==="Bearer "+token?reply({id:uid,email:"qa@example.test",is_anonymous:false}):reply({},401);
     return reply({ok:true});
   }
   if(req.headers.apikey!==secret)return reply({},403);
   if(p.endsWith("/rpc/dr_init_player"))return reply(null);
   if(p.endsWith("/rpc/dr_purchase")){
     assert.equal(body.p_user,uid);assert.equal(body.p_kind,"bike");
     const already=owned.includes(body.p_item_id);
     if(!already){cash-=250;owned.push(body.p_item_id);}
     return reply({ok:true,cash,already_owned:already});
   }
   if(p.endsWith("/rpc/dr_record_race")){
     assert.equal(body.p_user,uid);assert.ok(body.p_race_id);
     if(!recorded.has(body.p_race_id)){recorded.set(body.p_race_id,body);cash+=body.p_earnings;total+=body.p_earnings}
     return reply({ok:true,cash,lifetime_earned:total});
   }
   if(p.endsWith("/dr_profiles"))return reply([{username:"qa_rider",display_name:"QA Rider"}]);
   if(p.endsWith("/dr_wallets"))return reply([{cash,lifetime_earned:total}]);
   if(p.endsWith("/dr_player_bikes"))return reply(owned.map(bike_id=>({bike_id})));
   if(p.endsWith("/dr_player_skins"))return reply([{skin_id:"chai"}]);
   if(p.endsWith("/dr_settings")){if(req.method==="PATCH"){Object.assign(prefs,body);return reply([]);}return reply([prefs]);}
   if(p.endsWith("/dr_leaderboard"))return reply([]);
   reply({},404);
 });
 const mockPort=await listen(mock),port=42000+Math.floor(Math.random()*10000),dir=mkdtempSync(path.join(tmpdir(),"desirider-cloud-"));
 const child=spawn(process.execPath,["server/index.js"],{env:{...process.env,PORT:String(port),SUPABASE_URL:"http://127.0.0.1:"+mockPort,SUPABASE_SECRET_KEY:secret,DESIRIDER_CLOUD_JOURNAL:path.join(dir,"pending.json")},stdio:["ignore","pipe","pipe"]});
 let socket,interval;
 const base="http://127.0.0.1:"+port;
 async function call(route,body,accessToken=token){const r=await fetch(base+"/api/cloud/"+route,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json",...(accessToken?{Authorization:"Bearer "+accessToken}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
 try{
   await new Promise((r,j)=>{const t=setTimeout(()=>j(Error("server timeout")),5000);child.stdout.on("data",x=>{if(String(x).includes("running")){clearTimeout(t);r();}});child.once("exit",()=>j(Error("server exited")));});
   assert.equal((await call("status",undefined,null)).data.enabled,true);
   assert.equal((await call("account",undefined,null)).status,401);
   assert.equal((await call("account",undefined,"fake-token-not-valid-00")).status,401);
   const login=await call("auth/login",{email:"qa@example.test",password:"test-password"},null);
   assert.equal(login.data.access_token,token);
   const a=await call("account");assert.equal(a.data.wallet.cash,500);
   const p=await call("purchase",{kind:"bike",id:"cafe160"});assert.equal(p.data.wallet.cash,250);assert.equal(p.data.settings.bike_id,"cafe160");
   const second=await call("purchase",{kind:"bike",id:"cafe160"});assert.equal(second.data.wallet.cash,250);
   const forge=await call("reward",{p_earnings:999999,p_user:uid});assert.equal(forge.status,404);
   socket=io(base,{auth:{token},reconnection:false});
   await new Promise((r,j)=>{socket.once("connect",r);socket.once("connect_error",j);});
   const started=await emit(socket,"cloud-solo",{profile:{name:"ForgedName",bike:"thunder900"},options:{mode:"rush",route:"classic-rush0",city:"classic",traffic:false,bots:0}});
   assert.ok(started.game);assert.equal(started.game.riders[0].bike,"cafe160");assert.equal(started.game.riders[0].name,"QA Rider");
   interval=setInterval(()=>socket.emit("input",{forward:true,earnings:999999}),70);
   const actual=await new Promise((r,j)=>{const timeout=setTimeout(()=>j(Error("no verified delivery pickup")),13000);socket.on("state",g=>{const me=g.riders.find(x=>x.id===socket.id);if(me?.earnings>0){clearTimeout(timeout);r(me.earnings);}});});
   clearInterval(interval);socket.emit("leave");
   for(let i=0;i<30&&!recorded.size;i++)await wait(150);
   assert.equal(recorded.size,1);assert.equal([...recorded.values()][0].p_earnings,actual);
   assert.equal((await call("account")).data.wallet.cash,250+actual);
   assert.equal(secretLeak,false);
 }finally{clearInterval(interval);socket?.disconnect();child.kill();mock.close();rmSync(dir,{recursive:true,force:true});}
});
