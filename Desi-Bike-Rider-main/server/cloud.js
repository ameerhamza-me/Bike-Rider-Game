import {readFileSync,writeFileSync,renameSync,mkdirSync} from "node:fs";
import path from "node:path";
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "../src/shared/cloudConfig.js";

export class CloudError extends Error{
 constructor(message,status=400){super(message);this.status=status;}
}
const cleanError=(status)=>status===401?"Sign in again to continue.":status===429?"Too many requests. Wait and try again.":status>=500?"Cloud service temporarily unavailable.":"Cloud request was rejected.";
export function createCloud({url=process.env.SUPABASE_URL||SUPABASE_URL,publishable=process.env.SUPABASE_PUBLISHABLE_KEY||SUPABASE_PUBLISHABLE_KEY,secret=process.env.SUPABASE_SECRET_KEY||"",journalPath=process.env.DESIRIDER_CLOUD_JOURNAL||path.resolve(".cloud-pending.json"),fetcher=fetch}={}){
 const enabled=!!secret;
 const pending=new Map(), inFlight=new Set();
 if(enabled){
   try{
     const rows=JSON.parse(readFileSync(journalPath,"utf8"));
     for(const p of rows)if(p?.p_race_id&&p?.p_user)pending.set(p.p_race_id,p);
   }catch(e){if(e.code!=="ENOENT")console.warn("Could not read cloud pending rewards journal.");}
 }
 function journal(){
   mkdirSync(path.dirname(journalPath),{recursive:true});
   const temp=journalPath+".tmp";
   writeFileSync(temp,JSON.stringify([...pending.values()]),{mode:0o600});
   renameSync(temp,journalPath);
 }
 async function request(endpoint,{method="GET",body,token,admin=false,headers={}}={}){
   if(admin&&!enabled)throw new CloudError("Cloud setup required: run SETUP-CLOUD-WINDOWS.bat on your server.",503);
   const key=admin?secret:publishable;
   const auth=token?{Authorization:"Bearer "+token}:admin&&secret.startsWith("eyJ")?{Authorization:"Bearer "+secret}:{};
   let result;
   try{result=await fetcher(url.replace(/\/$/,"")+endpoint,{method,headers:{apikey:key,...auth,"Content-Type":"application/json",...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});}
   catch{throw new CloudError("Cannot reach Supabase. Check internet and project status.",503);}
   const data=await result.json().catch(()=>null);
   if(!result.ok){
     if(!admin&&endpoint.startsWith("/auth/v1/")&&method==="POST"&&result.status<500){
       const messages={invalid_credentials:"Incorrect email or password.",email_not_confirmed:"Confirm your email first, then sign in.",user_already_exists:"An account already exists. Sign in.",over_email_send_rate_limit:"Email rate limit reached. Try again later.",weak_password:"Choose a stronger password.",signup_disabled:"Email signups are disabled in Supabase."};
       throw new CloudError(messages[data?.code||data?.error_code]||cleanError(result.status),result.status);
     }
     // Do not echo keys, tokens, SQL errors, or request bodies to clients.
     if(admin&&data?.code==="23505")throw new CloudError("That username is already taken.",409);
     if(admin&&data?.code==="23514")throw new CloudError("Invalid profile or settings.",400);
     if(admin&&data?.code==="23503")throw new CloudError("This bike or skin is not owned.",400);
     throw new CloudError(cleanError(result.status),result.status>=500?503:admin?400:result.status);
   }
   return data;
 }
 function rpc(name,body){return request("/rest/v1/rpc/"+name,{method:"POST",admin:true,body});}
 async function user(token){
   if(typeof token!=="string"||token.length<20||token.length>8192)throw new CloudError("Sign in first.",401);
   const u=await request("/auth/v1/user",{token});
   if(!u?.id||u.is_anonymous||!u.email)throw new CloudError("An email account is required.",401);
   return u;
 }
 async function rows(name,id,select="*"){
   let endpoint="/rest/v1/"+name+"?select="+encodeURIComponent(select);
   if(id)endpoint+="&user_id=eq."+encodeURIComponent(id);
   return request(endpoint,{admin:true});
 }
 async function account(id){
   await rpc("dr_init_player",{p_user:id});
   const [profiles,wallets,bikes,skins,settings]=await Promise.all([
     rows("dr_profiles",id,"username,display_name"),rows("dr_wallets",id,"cash,lifetime_earned"),
     rows("dr_player_bikes",id,"bike_id"),rows("dr_player_skins",id,"skin_id"),rows("dr_settings",id,"bike_id,skin_id,city,mode,graphics,traffic,night")
   ]);
   if(!profiles?.[0]||!wallets?.[0]||!settings?.[0])throw new CloudError("Run the database setup SQL first.",503);
   return {profile:profiles[0],wallet:{cash:Number(wallets[0].cash),total:Number(wallets[0].lifetime_earned),bikes:bikes.map(x=>x.bike_id),unlocked:skins.map(x=>x.skin_id),best:{},combo:0},settings:settings[0]};
 }
 async function settings(id,data){
   const fields=["bike_id","skin_id","city","mode","graphics","traffic","night"],body={};
   for(const k of fields)if(Object.hasOwn(data,k))body[k]=data[k];
   if(Object.keys(body).length)await request("/rest/v1/dr_settings?user_id=eq."+encodeURIComponent(id),{method:"PATCH",admin:true,body});
 }
 async function purchase(id,kind,item){
   if(!["bike","skin"].includes(kind)||typeof item!=="string"||item.length>40)throw new CloudError("Invalid shop item.");
   const result=await rpc("dr_purchase",{p_user:id,p_kind:kind,p_item_id:item});
   if(!result?.ok)throw new CloudError("Not enough cash.",400);
   await settings(id,{[kind==="bike"?"bike_id":"skin_id"]:item});
   return account(id);
 }
 async function setProfile(id,username,name){
   if(typeof username!=="string"||!/^[a-z0-9_]{3,50}$/.test(username)||typeof name!=="string"||name.trim().length<2||name.trim().length>20)throw new CloudError("Username: 3–50 lowercase letters, digits or underscores. Rider name: 2–20 characters.");
   await rpc("dr_set_profile",{p_user:id,p_username:username,p_display_name:name.trim()});
   return account(id);
 }
 function enqueue(payload){
   if(!enabled)return;
   pending.set(payload.p_race_id,payload);
   try{journal();}catch{console.warn("Cloud reward journal could not be written; retrying in memory.");}
 }
 async function settle(payload){
   const id=payload.p_race_id;
   if(inFlight.has(id))return false;
   inFlight.add(id);
   try{
     const result=await rpc("dr_record_race",payload);
     if(!result?.ok)throw new Error("Invalid settlement response");
     pending.delete(id);try{journal();}catch{console.warn("Cloud journal update failed.");}
     return true;
   }catch{return false;}finally{inFlight.delete(id);}
 }
 async function retryPending(forUser){
   if(!enabled)return 0;
   for(const p of [...pending.values()]){if(!forUser||p.p_user===forUser)await settle(p);}
   return [...pending.values()].filter(p=>!forUser||p.p_user===forUser).length;
 }
 async function authAction(action,data,token){
   if(!enabled)throw new CloudError("Cloud setup required. Run SETUP-CLOUD-WINDOWS.bat on the host.",503);
   const paths={login:"/auth/v1/token?grant_type=password",signup:"/auth/v1/signup",refresh:"/auth/v1/token?grant_type=refresh_token",logout:"/auth/v1/logout"};
   if(!paths[action])throw new CloudError("Unknown auth action.");
   const body=action==="refresh"?{refresh_token:data.refresh_token}:action==="logout"?undefined:{email:String(data.email||"").trim(),password:String(data.password||"")};
   return request(paths[action],{method:"POST",body,token:action==="logout"?token:undefined});
 }
 return {enabled,user,account,settings,purchase,setProfile,enqueue,settle,retryPending,authAction,
   leaderboard:()=>request("/rest/v1/dr_leaderboard?select=username,total_earned,deliveries,races&order=total_earned.desc,deliveries.desc&limit=25",{admin:true})};
}

export async function handleCloudHttp(req,res,cloud){
 const p=new URL(req.url,"http://localhost").pathname;
 if(!p.startsWith("/api/cloud/"))return false;
 const send=(status,data)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(data));};
 try{
   if(p==="/api/cloud/status"&&req.method==="GET"){send(200,{enabled:cloud.enabled});return true;}
   if(!cloud.enabled)throw new CloudError("Cloud setup required. Run SETUP-CLOUD-WINDOWS.bat on the host.",503);
   const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
   let data={};
   if(req.method==="POST"){
     let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw new CloudError("Request too large.",413);}
     try{data=JSON.parse(raw||"{}");if(!data||typeof data!=="object"||Array.isArray(data))throw Error();}catch{throw new CloudError("Invalid request.");}
   }
   if(p.startsWith("/api/cloud/auth/")&&req.method==="POST"){
     const result=await cloud.authAction(p.split("/").at(-1),data,token);
     send(200,result??{ok:true});return true;
   }
   const u=await cloud.user(token);
   if(p==="/api/cloud/account"&&req.method==="GET"){
     const pending=await cloud.retryPending(u.id);send(200,{...await cloud.account(u.id),pending});return true;
   }
   if(p==="/api/cloud/purchase"&&req.method==="POST"){send(200,await cloud.purchase(u.id,data.kind,data.id));return true;}
   if(p==="/api/cloud/profile"&&req.method==="POST"){send(200,await cloud.setProfile(u.id,data.username,data.name));return true;}
   if(p==="/api/cloud/settings"&&req.method==="POST"){await cloud.settings(u.id,data);send(200,{ok:true});return true;}
   if(p==="/api/cloud/leaderboard"&&req.method==="GET"){send(200,await cloud.leaderboard());return true;}
   send(404,{error:"Unknown cloud route."});
 }catch(e){send(e instanceof CloudError?e.status:503,{error:e instanceof CloudError?e.message:"Cloud request failed. Try again."});}
 return true;
}
