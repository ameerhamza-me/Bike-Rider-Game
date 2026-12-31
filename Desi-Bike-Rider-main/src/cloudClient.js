const KEY="desirider-cloud-session-v1";
let session=null,refreshing=null;
try{session=JSON.parse(localStorage.getItem(KEY)||"null");}catch{}
function store(s){session=s;try{s?localStorage.setItem(KEY,JSON.stringify(s)):localStorage.removeItem(KEY);}catch{}}
function sessionFrom(d){
 if(!d?.access_token||!d?.refresh_token)return null;
 return {access_token:d.access_token,refresh_token:d.refresh_token,expires_at:d.expires_at||Math.floor(Date.now()/1000)+(d.expires_in||3600),email:d.user?.email||session?.email||""};
}
async function call(path,{method="GET",body,token}={}){
 const r=await fetch("/api/cloud/"+path,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.error||"Cloud unavailable.");return d;
}
export const cloudStatus=()=>call("status");
export const currentSession=()=>session;
export async function auth(action,email,password){
 const d=await call("auth/"+action,{method:"POST",body:{email,password}});
 const s=sessionFrom(d);if(s)store(s);
 return s;
}
export async function token(){
 if(!session)throw new Error("Sign in first.");
 if(session.expires_at*1000>Date.now()+60000)return session.access_token;
 if(!refreshing)refreshing=(async()=>{
   try{const d=await call("auth/refresh",{method:"POST",body:{refresh_token:session.refresh_token}});const fresh=sessionFrom(d);if(!fresh)throw Error("Sign in again.");store(fresh);return fresh.access_token;}
   finally{refreshing=null;}
 })();
 return refreshing;
}
export async function cloudCall(path,body){return call(path,{method:body===undefined?"GET":"POST",body,token:await token()});}
export async function logout(){
 try{if(session)await call("auth/logout",{method:"POST",body:{},token:await token()});}
 finally{store(null);}
}
