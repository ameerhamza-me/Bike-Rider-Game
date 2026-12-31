import React,{useRef,useState,useCallback,useEffect,useMemo} from "react";
import { Canvas } from "@react-three/fiber";
import { io } from "socket.io-client";
import World from "./components/World.jsx";
import BikeGarage from "./components/BikeGarage.jsx";
import { AudioCycle } from "./audio.js";
import {cloudStatus,currentSession,auth,token,cloudCall,logout} from "./cloudClient.js";
import {BIKES,getBike,ownsBike,buyBike,bikePerformance} from "./shared/bikes.js";
import { BUILTIN_VOICES } from "./voiceLibrary.js";
import { createGame, stepGame, snapshot, ROUTES, routesFor, makeRider, SKINS, EMPTY_INPUT, crashStage, TOP_SPEED, BOOST_TOP_SPEED } from "./shared/simulation.js";
import { X_ROADS,Z_ROADS,LIMIT,roadHalf,navigationFor,CITIES,getCity,toWorld,streetHalf,findRoadPath,distance,signalAhead } from "./shared/cityMap.js";

const blank=()=>({...EMPTY_INPUT});
const baseKeys={KeyW:"forward",ArrowUp:"forward",KeyS:"reverse",ArrowDown:"reverse",KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right",KeyE:"bump",KeyF:"drift",Space:"drift",KeyB:"boost",KeyR:"reset"};
const getSaved=(key,fallback)=>{try{return JSON.parse(localStorage.getItem("desirider-v4:"+key))??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem("desirider-v4:"+key,JSON.stringify(value))}catch{}};
const getKeys=layout=>({...baseKeys,ShiftLeft:"drift",ShiftRight:"drift"});
const modes=[{id:"rush",name:"Street Rush",desc:"3 quick deliveries · everyone has a parcel."},{id:"race",name:"Delivery race",desc:"Pick up and deliver before your rivals."},{id:"hold",name:"Parcel chase",desc:"Keep the shared parcel longest."},{id:"free",name:"Free ride",desc:"Explore the city at your pace."}];
const formatTime=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
const getDefaultQuality=()=>window.matchMedia("(pointer: coarse)").matches&&!window.matchMedia("(any-pointer: fine)").matches?"low":"medium";
const routeColor=stage=>stage==="drop"?"#7cffab":stage==="chase"?"#ff9d60":"#ffe46c";
const navIcon={straight:"↑",left:"↰",right:"↱",around:"↶",arrive:"◎",hold:"◆"};
const mapCache=new Map();
function mapRoads(c){
 if(mapCache.has(c.id))return mapCache.get(c.id);
 const out=[];
 for(const axis of ["x","z"]){
  const road=axis==="x"?c.x:c.z,other=axis==="x"?c.z:c.x;
  for(let i=0;i<road.length;i++){
   const points=[],a=other[0]-20,b=other.at(-1)+20;
   for(let t=a;t<b+1;t+=20){const p=axis==="x"?toWorld(c,road[i],Math.min(t,b)):toWorld(c,Math.min(t,b),road[i]);points.push(p.x+","+p.z);}
   const end=axis==="x"?toWorld(c,road[i],b):toWorld(c,b,road[i]);points.push(end.x+","+end.z);
   out.push({id:axis+i,points:points.join(" "),width:streetHalf(c,axis,i)*2});
  }
 }
 mapCache.set(c.id,out);return out;
}
function CityRoads({city,viewBox}){
 return <svg className="map-roads" viewBox={viewBox} preserveAspectRatio="none" aria-hidden="true">{mapRoads(city).map(r=><polyline key={r.id} points={r.points} fill="none" stroke="#778985" strokeWidth={r.width} strokeLinejoin="round"/>)}</svg>;
}
function RoutePreview({cityId,route,onClose}){
 const city=getCity(cityId),half=city.limit+30,viewBox=[-half,-half,half*2,half*2].join(" ");
 const r=makeRider("route","Rider",SKINS[0].color,0,false,cityId),p1=findRoadPath(r,route.pickup,cityId),p2=findRoadPath(route.pickup,route.drop,cityId);
 const paths=route.jobs?route.jobs.flatMap((job,i)=>[findRoadPath(i?route.jobs[i-1].drop:r,job.pickup,cityId),findRoadPath(job.pickup,job.drop,cityId)]):[p1,p2];
 const total=paths.reduce((sum,path)=>sum+path.slice(1).reduce((a,b,i)=>a+distance(path[i],b),0),0);
 const point=(p,color)=><circle cx={p.x} cy={p.z} r={half*.021} fill={color} stroke="#162728" strokeWidth={half*.006}/>;
 return <div className="modal-backdrop"><section className="modal map-modal"><div className="modal-title"><h2>Route preview</h2><button className="icon-btn" aria-label="Close preview" onClick={onClose}>×</button></div>
   <p>{city.name} · {route.name}</p><div className="route-preview-map">
   <CityRoads city={city} viewBox={viewBox}/><svg className="map-route" viewBox={viewBox} preserveAspectRatio="none">
    {paths.map((path,i)=><polyline key={i} points={path.map(p=>p.x+","+p.z).join(" ")} fill="none" stroke={i%2?"#78ec9e":"#ffe46c"} strokeWidth={Math.max(6,half*.014)} strokeLinejoin="round" strokeLinecap="round"/>)}
    {point(r,"#ffffff")}{(route.jobs||[route]).map((job,i)=><React.Fragment key={i}>{point(job.pickup,"#ffe46c")}{point(job.drop,"#78ec9e")}</React.Fragment>)}
   </svg></div><div className="route-preview-info"><strong>{(total/1000).toFixed(2)} km</strong><small>{route.jobs?"Three delivery stops":route.pickupName+" → "+route.dropName}</small></div><p>Yellow: reach the parcel. Green: take the parcel to the delivery address.</p><button className="primary" onClick={onClose}>Ready to ride</button>
 </section></div>;
}
function MiniMap({g,id,nav,large=false}){
  const me=g.riders.find(r=>r.id===id)||g.riders[0]||{x:0,z:0};
  const city=getCity(g.options.city),limit=city.limit+30,half=large?limit:city.id==="classic"?125:175,cx=large?0:Math.max(-limit+half,Math.min(limit-half,me.x)),cz=large?0:Math.max(-limit+half,Math.min(limit-half,me.z));
  const nx=n=>(n-cx+half)/(half*2)*100+"%",nz=n=>(n-cz+half)/(half*2)*100+"%";
  const point=(p,cls,label,style={})=><span key={p.id||label} className={"map-point "+cls} style={{left:nx(p.x),top:nz(p.z),...style}} title={label}/>;
  const c=routeColor(nav?.stage),stroke=large?Math.max(8,half*.018):4;
  return <div className={"minimap "+(large?"large-map":"")} aria-label="City map with live route">
    {city.id==="classic"?<>{X_ROADS.map((x,i)=><div key={"x"+x} className="map-street vertical" style={{left:nx(x),width:roadHalf(i)/half*100+"%"}}/>)}
    {Z_ROADS.map((z,i)=><div key={"z"+z} className="map-street horizontal" style={{top:nz(z),height:roadHalf(i)/half*100+"%"}}/>)}</>:<CityRoads city={city} viewBox={[cx-half,cz-half,half*2,half*2].join(" ")}/>}
    {nav?.points?.length>1&&<svg className="map-route" viewBox={[cx-half,cz-half,half*2,half*2].join(" ")} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={nav.points.map(p=>p.x+","+p.z).join(" ")} fill="none" stroke="#14232b" strokeWidth={stroke*1.85} strokeLinejoin="round" strokeLinecap="round"/>
      <polyline points={nav.points.map(p=>p.x+","+p.z).join(" ")} fill="none" stroke={c} strokeWidth={stroke} strokeLinejoin="round" strokeLinecap="round"/>
    </svg>}
    {g.riders.filter(r=>r.id!==id).map(r=>point(r,"rival-point",r.name))}
    {g.options.mode==="race"&&large&&point(g.route.pickup,"parcel-point","Pickup")}
    {g.options.mode==="race"&&large&&point(g.route.drop,"drop-point","Delivery")}
    {nav?.target&&point(nav.target,"target-point",nav.title,{background:c,left:Math.max(5,Math.min(95,(nav.target.x-cx+half)/(half*2)*100))+"%",top:Math.max(5,Math.min(95,(nav.target.z-cz+half)/(half*2)*100))+"%"})}
    {g.riders.filter(r=>r.id===id).map(r=>point(r,"self-point","You",{transform:"translate(-50%,-50%) rotate("+(-r.yaw)+"rad)"}))}
    <span className="map-n">N ↑</span>
  </div>;
}
function Toggle({value,onChange,label}){
  return <button type="button" className={"toggle "+(value?"on":"")} role="switch" aria-checked={value} onClick={()=>onChange(!value)}><span>{label}</span><i/></button>;
}
function Logo(){return <div className="brand"><span className="brand-icon" aria-hidden="true"><b>DR</b></span><div className="brand-name">DESI <em>RIDER</em><small>STREET DELIVERY RACING</small></div></div>}
function AudioPanel({audio,mode,setMode,files,setFiles,onClose}){
  return <div className="modal-backdrop"><section className="modal audio-panel">
    <div className="modal-title"><h2>Sound settings</h2><button className="icon-btn" onClick={onClose} aria-label="Close settings">×</button></div>
    <div className="setting-label">Audio mode</div>
    <div className="choices">{[["effects","Bike + collision sounds"],["mute","Muted"]].map(([v,l])=><button key={v} onClick={()=>setMode(v)} className={mode===v?"selected":""}>{l}</button>)}</div>
    <p className="muted">Funny voice reactions are disabled. Motorcycle engine and collision sound effects remain enabled.</p>
    <button className="primary" onClick={onClose}>Done</button>
  </section></div>;
}
export default function App(){
  const [profile,setProfile]=useState(()=>{const p=getSaved("profile",{name:"",skin:"chai"});const b=getBike(p.bike);return {...p,bike:ownsBike(getSaved("wallet",{}),b.id)?b.id:BIKES[0].id}});
  const [options,setOptions]=useState(()=>{
    const old=getSaved("options",{city:"classic",traffic:true,night:false,bots:3});
    const existing=getSaved("rushOptions",null);
    return existing||{...old,mode:"rush",route:routesFor(old.city,"rush")[0].id,bots:Math.min(3,old.bots??3)};
  });
  const [quality,setQuality]=useState(()=>getSaved("quality",getDefaultQuality()));
  const [renderQuality,setRenderQuality]=useState(quality);
  const [layout,setLayout]=useState(()=>getSaved("layout","drift"));
  const [guestWallet,setWallet]=useState(()=>getSaved("wallet",{cash:0,total:0,unlocked:[],best:{},combo:0}));
  const [signedIn,setSignedIn]=useState(()=>!!currentSession()),[cloudEnabled,setCloudEnabled]=useState(false),[cloudAccount,setCloudAccount]=useState(null);
  const [accountOpen,setAccountOpen]=useState(false),[authMode,setAuthMode]=useState("login"),[accountEmail,setAccountEmail]=useState(""),[accountPassword,setAccountPassword]=useState(""),[accountName,setAccountName]=useState(""),[accountUsername,setAccountUsername]=useState(""),[accountMessage,setAccountMessage]=useState(""),[accountBusy,setAccountBusy]=useState(false),[leaders,setLeaders]=useState(null);
  const wallet=signedIn?(cloudAccount?.wallet||{cash:0,total:0,bikes:[],unlocked:[],best:{},combo:0}):guestWallet;
  const signedRef=useRef(signedIn);signedRef.current=signedIn;
  const [celebrate,setCelebrate]=useState(null);
  const [goFlash,setGoFlash]=useState(false);
  const keys=useMemo(()=>getKeys(layout),[layout]);
  const [view,setView]=useState("menu");
  const [playType,setPlayType]=useState(null);
  const [room,setRoom]=useState(null);
  const [publicMode,setPublicMode]=useState(()=>getSaved("publicMode","rush"));
  const [onlineRoom,setOnlineRoom]=useState(null);
  const [networkError,setNetworkError]=useState("");
  const [playersOpen,setPlayersOpen]=useState(false);
  const [joinCode,setJoinCode]=useState(new URLSearchParams(location.search).get("room")||"");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [paused,setPaused]=useState(false);
  const [audioOpen,setAudioOpen]=useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const [soundMode,setSoundMode]=useState("effects");
  const [mapOpen,setMapOpen]=useState(false);
  const [garageOpen,setGarageOpen]=useState(false);
  const [routePreview,setRoutePreview]=useState(false);
  const [files,setFiles]=useState(()=>BUILTIN_VOICES.map(c=>c.name));
  const [toast,setToast]=useState("");
  const [reaction,setReaction]=useState(null),[stunt,setStunt]=useState(null);
  const [cameraTight,setCameraTight]=useState(false);
  const audio=useMemo(()=>{const a=new AudioCycle();a.setMode("effects");return a},[]);
  const initial=useMemo(()=>createGame({city:"lahore",mode:"free",traffic:true,bots:0},[{id:"preview",name:"Rider",color:SKINS[0].color}]),[]);
  const source=useRef(initial);
  const [hud,setHud]=useState(()=>snapshot(initial));
  const [playerId,setPlayerId]=useState("preview");
  const playerIdRef=useRef("preview"), modeRef=useRef("preview"),viewRef=useRef("menu");
  const socketRef=useRef(null),input=useRef(blank()),held=useRef(new Set()),touch=useRef(new Map());
  const accumulator=useRef(0),hudClock=useRef(0),lastEvent=useRef(0),pauseRef=useRef(false),cam=useRef(false),toastTimer=useRef(null),lastSend=useRef(0);
  const earnedRef=useRef(0),resultSaved=useRef(false),warningRef=useRef(false),fpsRef=useRef({frames:0,time:0,slow:0}),resetPulse=useRef(0),layoutRef=useRef(layout);
  useEffect(()=>{if(!signedIn)save("profile",profile)},[profile,signedIn]);
  useEffect(()=>{if(!signedIn)save("rushOptions",options)},[options,signedIn]);
  useEffect(()=>{if(!signedIn)save("quality",quality);setRenderQuality(quality)},[quality,signedIn]);
  useEffect(()=>{save("layout",layout);layoutRef.current=layout},[layout]);
  useEffect(()=>{save("wallet",guestWallet)},[guestWallet]);
  useEffect(()=>{if(playType)save("playType",playType)},[playType]);
  useEffect(()=>{save("publicMode",publicMode)},[publicMode]);
  const resetInput=useCallback(()=>{held.current.clear();touch.current.clear();input.current=blank();},[]);
  const sync=useCallback(()=>{
    const next=blank();held.current.forEach(k=>{if(keys[k])next[keys[k]]=true});touch.current.forEach(a=>next[a]=true);input.current=next;
  },[keys]);
  const showToast=useCallback((text)=>{setToast(text);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),2100)},[]);
  const switchView=useCallback(v=>{viewRef.current=v;setView(v);},[]);
  const loadAccount=useCallback(async(initial=false)=>{
    const a=await cloudCall("account");
    if(!currentSession())return;
    setCloudAccount(a);
    if(initial){
      setProfile({name:a.profile.display_name,skin:a.settings.skin_id,bike:a.settings.bike_id});
      setAccountName(a.profile.display_name);setAccountUsername(a.profile.username);
      setOptions(o=>({...o,city:a.settings.city,mode:a.settings.mode,route:routesFor(a.settings.city,a.settings.mode)[0].id,traffic:a.settings.traffic,night:a.settings.night}));
      setQuality(a.settings.graphics);
    }
    return a;
  },[]);
  useEffect(()=>{
    cloudStatus().then(async s=>{setCloudEnabled(s.enabled);if(currentSession()&&s.enabled){setSignedIn(true);try{await loadAccount(true)}catch(e){setAccountMessage(e.message);setAccountOpen(true);}}else if(currentSession()&&!s.enabled){setAccountMessage("Cloud server not configured. Sign out to play as guest.");}}).catch(()=>setCloudEnabled(false));
  },[loadAccount]);
  async function submitAuth(e){
    e.preventDefault();if(accountBusy)return;setAccountBusy(true);setAccountMessage("");
    try{
      const session=await auth(authMode,accountEmail,accountPassword);setAccountPassword("");
      if(!session){setAuthMode("login");setAccountMessage("Check your email to confirm the account, then sign in.");return;}
      setSignedIn(true);await loadAccount(true);setAccountMessage("Cloud progress connected.");setAccountOpen(false);
    }catch(e){setAccountMessage(e.message);}finally{setAccountBusy(false);}
  }
  async function signOut(){
    if(accountBusy)return;setAccountBusy(true);setAccountMessage("");
    try{await logout();}catch{}finally{
      setSignedIn(false);setCloudAccount(null);setLeaders(null);setAccountOpen(false);setAccountPassword("");
      const p=getSaved("profile",{name:"",skin:"chai",bike:"classic70"});setProfile({...p,bike:ownsBike(getSaved("wallet",{}),p.bike)?getBike(p.bike).id:BIKES[0].id});
      setOptions(getSaved("rushOptions",options));setQuality(getSaved("quality",getDefaultQuality()));setAccountBusy(false);
    }
  }
  async function saveAccountProfile(e){
    e.preventDefault();if(accountBusy)return;setAccountBusy(true);setAccountMessage("");
    try{const a=await cloudCall("profile",{username:accountUsername.trim().toLowerCase(),name:accountName.trim()});setCloudAccount(a);setProfile(p=>({...p,name:a.profile.display_name}));setAccountMessage("Profile saved.");}
    catch(e){setAccountMessage(e.message);}finally{setAccountBusy(false);}
  }
  async function showLeaders(){
    setAccountMessage("");try{setLeaders(await cloudCall("leaderboard"));}catch(e){setAccountMessage(e.message);}
  }
  async function saveCloudSettings(){
    if(!signedRef.current)return null;
    if(!cloudAccount)throw Error("Cloud account unavailable. Open Account to reconnect.");
    await cloudCall("settings",{city:options.city,mode:playType==="public"?publicMode:options.mode,graphics:quality,traffic:options.traffic,night:options.night,bike_id:profile.bike,skin_id:profile.skin});
    return token();
  }

  const publish=useCallback(g=>{
    const snap=g.contacts?snapshot(g,playerIdRef.current):g;setHud(snap);
    const own=snap.riders.find(r=>r.id===playerIdRef.current);
    const gain=Math.max(0,(own?.earnings||0)-earnedRef.current);
    if(gain){earnedRef.current=own.earnings;if(!signedRef.current)setWallet(w=>({...w,cash:w.cash+gain,total:w.total+gain}));}
    if(!snap.ended&&snap.options.mode!=="free"&&snap.timeLeft<=10&&snap.timeLeft>0&&!warningRef.current){warningRef.current=true;audio.effect("warning");}
    for(const e of snap.events||[]){
      if(e.id<=lastEvent.current)continue;
      lastEvent.current=e.id;
      if(e.rider!==playerIdRef.current)continue;
      if(e.type==="crash"){
        if(snap.elapsed-(e.at??snap.elapsed)<.7){audio.collision(e.major,{immediate:true});setReaction(null);}
        if(e.major)showToast("Hard crash · recovery protected");
      }
      if(e.type==="near"){audio.effect("near");setStunt({id:e.id,label:e.streak>1?"NEAR MISS ×"+e.streak:"NEAR MISS",sub:"+9% boost · +"+e.amount+" cash"});}
      if(e.type==="delivery"){clearTimeout(toastTimer.current);setToast("");audio.effect("delivery");setCelebrate({id:e.id,text:"DELIVERY "+e.job+"/"+e.total,sub:"+10s · +40 cash"});}
      if(e.type==="finish")showToast("All deliveries complete!");
      if(e.type==="recover")showToast("Back on the road! · 2s protection");
      if(e.type==="pickup"){audio.effect("pickup");showToast(e.bonus?"Parcel collected! +10s":"Parcel collected!");setCelebrate({id:e.id,text:"PARCEL COLLECTED",sub:e.bonus?"+10s":""});}
      if(e.type==="win"){clearTimeout(toastTimer.current);setToast("");audio.effect("delivery");setCelebrate({id:e.id,text:"DELIVERED!",sub:"+10s · +60 cash"});}
      if(e.type==="coin"){audio.effect("coin");showToast("+5 cash");}
      if(e.type==="reset")showToast("Bike reset to route");
      if(e.type==="hazard"){audio.effect("crash");showToast(e.kind==="breaker"?"Speed breaker":"Pothole");}
      if(e.type==="drop")showToast("Parcel dropped!");
      if(e.type==="power")showToast(({shield:"Shield activated",boost:"Turbo charged",slick:"Slippery controls!",pulse:"Long-reach bump charged"})[e.kind]||"Power-up collected");
      if(e.type==="boost")audio.effect("boost");
      if(e.type==="bump")showToast("Rival bumped!");
    }
    if(snap.ended&&viewRef.current==="race"){
      if(!resultSaved.current){resultSaved.current=true;const won=["race","rush"].includes(snap.options.mode)&&snap.winner===playerIdRef.current;const time=own?.activeTime??snap.raceClock??snap.elapsed;const key=snap.options.city+":"+snap.route.id;
        if(!signedRef.current)setWallet(w=>({...w,combo:won&&time<snap.route.time*.8?w.combo+1:0,best:won?{...w.best,[key]:Math.min(w.best[key]||Infinity,time)}:w.best}));}
      resetInput();pauseRef.current=false;setPaused(false);switchView("result");}
  },[audio,resetInput,showToast,switchView]);
  const startRace=useCallback((g,id,mode)=>{
    resetInput();setMapOpen(false);audio.unlock();audio.resetCycle();earnedRef.current=0;resultSaved.current=false;warningRef.current=false;resetPulse.current=0;fpsRef.current={frames:0,time:0,slow:0};setCelebrate(null);setReaction(null);setStunt(null);setRenderQuality(quality);
    modeRef.current=mode;playerIdRef.current=id;setPlayerId(id);source.current=g;
    lastEvent.current=g.events?.at(-1)?.id||0;hudClock.current=0;accumulator.current=0;pauseRef.current=false;setPaused(false);
    setHud(g.contacts?snapshot(g,id):g);setRoom(null);setPlayersOpen(false);setNetworkError("");setError("");setBusy(false);switchView("race");
  },[audio,resetInput,switchView,quality]);
  function updateOptions(k,v){setOptions(o=>{const next={...o,[k]:v};if(k==="city"||k==="mode")next.route=routesFor(next.city,next.mode)[0].id;return next});}
  const cityPicker=<label className="field">City map<select aria-label="City map" value={options.city} disabled={busy} onChange={e=>updateOptions("city",e.target.value)}>{CITIES.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>;
  function leave(){
    modeRef.current="preview";viewRef.current="menu";
    const old=socketRef.current;socketRef.current=null;old?.disconnect();
    setOnlineRoom(null);setNetworkError("");setPlayersOpen(false);setMapOpen(false);
    audio.resetCycle();audio.updateEngine(0,false);modeRef.current="preview";resetInput();pauseRef.current=false;setPaused(false);setRoom(null);setError("");setBusy(false);
    const g=createGame({city:options.city,mode:"free",traffic:options.traffic,night:options.night,bots:0},[{id:"preview",name:profile.name,bike:profile.bike,color:SKINS.find(s=>s.id===profile.skin)?.color}]);
    source.current=g;playerIdRef.current="preview";setPlayerId("preview");lastEvent.current=0;setHud(snapshot(g));setPlayType(null);switchView("menu");if(signedRef.current)setTimeout(()=>loadAccount().catch(e=>showToast(e.message)),800);
  }
  function validName(){if(signedRef.current&&!cloudAccount){setError("Cloud account unavailable. Open Account to reconnect.");return false;}if(profile.name.trim().length<2){setError("Enter a rider name (at least 2 characters).");return false;}return true;}
  function choosePlay(type){if(!validName())return;setError("");setPlayType(type);}
  function startSolo(){
    if(!validName())return;if(signedRef.current){online("cloud-solo");return;}audio.unlock();socketRef.current?.emit("leave");setOnlineRoom(null);
    const game=createGame(options,[{id:"solo",name:profile.name,bike:profile.bike,color:SKINS.find(s=>s.id===profile.skin)?.color}]);if(game.options.mode==="free"){game.countdown=3;game.riders[0].recoverUntil=5;}startRace(game,"solo","solo");
  }
  const connect=accessToken=>{
    if(socketRef.current)return socketRef.current;
    const socket=io({autoConnect:false,reconnection:false,timeout:10000,auth:accessToken?{token:accessToken}:{}});
    socketRef.current=socket;
    socket.on("lobby",r=>{if(viewRef.current==="lobby")setRoom(r);if(modeRef.current==="online")setOnlineRoom(r);});
    socket.on("race-start",g=>{if(viewRef.current==="lobby"||viewRef.current==="result")startRace(g,socket.id,"online");});
    socket.on("state",g=>{if(modeRef.current==="online"){source.current=g;publish(g)}});
    socket.on("cloud-saved",({saved})=>{if(saved){loadAccount().then(()=>showToast("Cloud cash saved")).catch(()=>showToast("Cash saved. Refresh account to view."));}else showToast("Cloud save pending · retrying");});
    socket.on("connect_error",e=>{setError(e.message||"Connection failed");setBusy(false);});
    socket.on("disconnect",()=>{if(socketRef.current!==socket)return;if(modeRef.current==="online"||viewRef.current==="lobby"){setNetworkError("Connection lost. Return to the menu to find another room.");resetInput();setBusy(false);}});
    socket.connect();return socket;
  };
  async function online(action){
    if(!validName())return;audio.unlock();setError("");setBusy(true);
    let accessToken;try{accessToken=await saveCloudSettings();}catch(e){setError(e.message);setBusy(false);return;}
    if(action==="cloud-solo"&&socketRef.current){const old=socketRef.current;socketRef.current=null;old.disconnect();await new Promise(r=>setTimeout(r,150));}
    const s=connect(accessToken);if(!s.connected)s.connect();
    s.timeout(18000).emit(action,{profile,options,code:joinCode,mode:publicMode},(err,result)=>{
      if(socketRef.current!==s)return;
      setBusy(false);
      if(err||!result||result.error){setError(result?.error||"Could not reach the multiplayer server.");return}
      setOnlineRoom(result.room);
      if(result.game){if(viewRef.current!=="race")startRace(result.game,result.id,"online");return;}
      modeRef.current="online-lobby";
      setRoom(result.room);playerIdRef.current=result.id;setPlayerId(result.id);switchView("lobby");
    });
  }
  function beginRoom(){socketRef.current?.timeout(5000).emit("start",(err,result)=>{if(err||result?.error)setError(result?.error||"Could not start room.");});}
  useEffect(()=>{if(modeRef.current==="online"&&onlineRoom?.type==="solo")socketRef.current?.emit("pause-solo",paused);},[paused,onlineRoom?.type]);
  const changeSound=m=>{audio.setMode(m);setSoundMode(m);audio.unlock();};
  const togglePause=useCallback(()=>{
    if(viewRef.current!=="race")return;
    resetInput();
    setPaused(p=>{pauseRef.current=!p;return !p;});
  },[resetInput]);
  useEffect(()=>{
    const down=e=>{
      if(viewRef.current!=="race")return;
      if(e.code==="Escape"||e.code==="KeyP"){e.preventDefault();if(!e.repeat)togglePause();return;}
      if(e.code==="KeyV"){if(!e.repeat){cam.current=!cam.current;setCameraTight(cam.current)}return;}
      if(!keys[e.code])return;
      if(e.code==="KeyR"&&!e.repeat&&!pauseRef.current)resetPulse.current=.22;
      e.preventDefault();if(!pauseRef.current){held.current.add(e.code);sync();}
    };
    const up=e=>{if(keys[e.code]){held.current.delete(e.code);sync();}};
    const blur=()=>{resetInput();if(viewRef.current==="race"){pauseRef.current=true;setPaused(true);}};
    const visibility=()=>{if(document.hidden)blur();};
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
    return()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur);document.removeEventListener("visibilitychange",visibility);};
  },[resetInput,sync,togglePause,keys]);
  useEffect(()=>{
    if(view==="menu"){
      const g=createGame({city:options.city,mode:"free",traffic:options.traffic,night:options.night,bots:0},[{id:"preview",name:profile.name,bike:profile.bike,color:SKINS.find(s=>s.id===profile.skin)?.color}]);
      source.current=g;playerIdRef.current="preview";setPlayerId("preview");setHud(snapshot(g));
    }
  },[options.city,options.night,options.traffic,profile.skin,profile.bike,view]);
  useEffect(()=>()=>{socketRef.current?.disconnect();audio.disposeClips();clearTimeout(toastTimer.current);},[audio]);
  const advance=useCallback(rawDt=>{
    const dt=Math.min(rawDt,.10);
    if(viewRef.current==="race"&&!pauseRef.current&&rawDt>0){
      const f=fpsRef.current;f.frames++;f.time+=rawDt;
      if(f.time>=1){f.slow=f.frames/f.time<30?f.slow+f.time:0;f.frames=0;f.time=0;
        if(f.slow>=4){f.slow=0;setRenderQuality(q=>q==="high"?"medium":"low");}}
    }
    if(modeRef.current==="preview"){
      if(source.current.contacts){if(source.current.riders[0])source.current.riders[0].recoverUntil=1e9;accumulator.current+=Math.min(dt,.05);while(accumulator.current>=1/30){stepGame(source.current,{},1/30);accumulator.current-=1/30;}}
      return;
    }
    if(viewRef.current!=="race"){audio.updateEngine(0,false);return;}
    const own=source.current?.riders?.find(r=>r.id===playerIdRef.current);
    audio.updateEngine(own?.speed||0,!pauseRef.current&&!own?.crash,{throttle:input.current.forward,boost:own?.boost>source.current.elapsed,drift:own?.drifting,bikeId:own?.bike,equalBikes:!!source.current.equalBikes});
    const driveInput=resetPulse.current>0?{...input.current,reset:true}:input.current;
    resetPulse.current=Math.max(0,resetPulse.current-dt);
    if(modeRef.current==="solo"&&!pauseRef.current){
      accumulator.current=Math.min(.2,accumulator.current+dt);
      while(accumulator.current>=1/30){stepGame(source.current,{[playerIdRef.current]:driveInput},1/30);accumulator.current-=1/30;}
      hudClock.current+=dt;if(hudClock.current>=.1){hudClock.current=0;publish(source.current);}
    }
    if(modeRef.current==="online"){
      lastSend.current+=dt;
      if(lastSend.current>.04){lastSend.current=0;socketRef.current?.volatile.emit("input",pauseRef.current?blank():driveInput)}
    }
  },[publish,audio]);
  const own=hud.riders.find(r=>r.id===playerId)||hud.riders[0];
  const racing=view==="race"||view==="result";
  const rideStats=bikePerformance(own?.bike,hud.equalBikes);
  const currentOpts=racing?hud.options:options;
  const nav=useMemo(()=>navigationFor(hud,playerId),[hud,playerId]);
  const objective=hud.options.mode==="rush"&&own?.finishedAt!=null?"Finished":hud.options.mode==="free"?"Free ride":nav?.stage==="hold"?"Keep the parcel":nav?.stage==="drop"?"Delivery":nav?.stage==="chase"?"Chase carrier":"Pickup";
  const holdRank=(hud.ranking||[]).map(x=>({...hud.riders.find(r=>r.id===x.id),remaining:x.remaining}));
  const rank=holdRank.findIndex(r=>r.id===playerId)+1,nearest=holdRank[Math.max(0,rank-2)];
  const best=wallet.best[hud.options.city+":"+hud.route.id];
  const winner=hud.riders.find(r=>r.id===hud.winner);
  const injury=crashStage(own,hud.elapsed);
  const currentCity=getCity(currentOpts.city),signal=racing&&own?signalAhead(currentCity,own.x,own.z,own.yaw,hud.elapsed):null;
  const startCount=hud.countdown&&hud.elapsed<hud.countdown?Math.ceil(hud.countdown-hud.elapsed):0;
  useEffect(()=>{if(!reaction)return;const t=setTimeout(()=>setReaction(null),2600);return()=>clearTimeout(t)},[reaction]);
  useEffect(()=>{if(!stunt)return;const t=setTimeout(()=>setStunt(null),1250);return()=>clearTimeout(t)},[stunt]);
  useEffect(()=>{if(!celebrate)return;const t=setTimeout(()=>setCelebrate(null),1700);return()=>clearTimeout(t)},[celebrate]);
  useEffect(()=>{if(view==="race"&&startCount===0){setGoFlash(true);const t=setTimeout(()=>setGoFlash(false),800);return()=>clearTimeout(t)}},[startCount,view]);
  function changeSetup(){const type=playType||"solo";leave();setPlayType(type);}
  function rematch(){if(modeRef.current==="solo"||onlineRoom?.type==="solo")startSolo();else if(onlineRoom?.type==="public")online("match");else if(onlineRoom?.host===playerId){socketRef.current?.emit("rematch",result=>{if(result?.error)showToast(result.error);});}else showToast("Waiting for the room host to start a rematch");}
  async function selectSkin(s){if(signedRef.current){await selectCloudItem("skin",s.id);return;}if(s.cost&&!wallet.unlocked.includes(s.id)){if(wallet.cash<s.cost){showToast("Earn "+s.cost+" cash to unlock");return;}setWallet(w=>({...w,cash:w.cash-s.cost,unlocked:[...w.unlocked,s.id]}));}setProfile(p=>({...p,skin:s.id}));}
  async function selectBike(b){
    if(signedRef.current){await selectCloudItem("bike",b.id);return;}
    const result=buyBike(wallet,b.id);
    if(!result.ok){showToast("Need "+Math.max(0,b.cost-wallet.cash)+" more cash");return;}
    setWallet(result.wallet);setProfile(p=>({...p,bike:b.id}));
    if(result.wallet!==wallet)showToast(b.name+" purchased!");
  }
  async function selectCloudItem(kind,id){
    if(accountBusy||!cloudAccount)return;
    setAccountBusy(true);
    try{const a=await cloudCall("purchase",{kind,id});setCloudAccount(a);setProfile(p=>({...p,[kind==="bike"?"bike":"skin"]:id}));showToast("Cloud garage saved");}
    catch(e){showToast(e.message);}finally{setAccountBusy(false);}
  }
  const selectedRoute=routesFor(options.city,options.mode).find(r=>r.id===options.route)||routesFor(options.city,options.mode)[0];
  function control(action,label,content,accent=false){
    return <button className={"touch-control "+(accent?"accent":"")} aria-label={label} type="button" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);touch.current.set(e.pointerId,action);sync()}} onPointerUp={e=>{touch.current.delete(e.pointerId);sync()}} onPointerCancel={e=>{touch.current.delete(e.pointerId);sync()}} onLostPointerCapture={e=>{touch.current.delete(e.pointerId);sync()}}>{content}</button>;
  }
  return <main className={"app "+(racing?"racing":"menu-view")}>
    <div className="world">
      <Canvas frameloop={racing?"always":"demand"} shadows={renderQuality!=="low"} dpr={renderQuality==="low"?1:renderQuality==="medium"?1.15:Math.min(1.65,window.devicePixelRatio||1)} camera={{position:[6,6,30],fov:57,near:.1,far:285}} gl={{antialias:renderQuality!=="low",powerPreference:"high-performance"}} fallback={<div className="webgl-error">WebGL is required to play DESI RIDER.</div>}>
        <World source={source} ids={hud.riders} playerId={playerId} quality={renderQuality} night={currentOpts.night} trafficCount={hud.traffic.length} itemCount={hud.items.length} cityId={currentCity.id} preview={!racing} advance={advance} cameraMode={cam} navigation={racing?nav:null}/>
      </Canvas>
    </div>
    {!racing&&<div className="menu-shade"/>}
    <header className="topbar"><Logo/><div className="top-actions">
      {!racing&&<button className="icon-btn cloud-account-btn" onClick={()=>{setAccountOpen(true);setAccountMessage("");if(signedRef.current&&cloudEnabled)loadAccount().catch(e=>setAccountMessage(e.message));}}>{signedIn?"Account":"Login / Sign up"}</button>}
      <button onClick={()=>setAudioOpen(true)} className="icon-btn" aria-label="Sound settings">♪ {soundMode==="mute"?"Off":"Sound"}</button>
      <button onClick={()=>setHelpOpen(true)} className="icon-btn" aria-label="Controls">?</button>
    </div></header>
    {view==="menu"&&<section className={"setup "+(!playType?"entry-setup":"config-setup")}>
      {!playType?<><div className="menu-intro"><div className="edition-label">STREET RUSH EDITION</div><h1>Own the<br/><span>streets.</span></h1><p>Fast deliveries. Tight streets. Crazy traffic.</p></div>
        <div className="cloud-status" role="status">{signedIn?(cloudAccount?"Cloud account · Cash "+wallet.cash+" · "+(cloudAccount.pending?"save pending":"server balance"):"Cloud account · reconnect required"):"Guest · local progress only"}</div>
        <label className="field entry-name">Rider name<input aria-label="Rider name" placeholder="Enter your name" maxLength={20} readOnly={signedIn} value={profile.name} onChange={e=>{setProfile(p=>({...p,name:e.target.value}));setError("")}}/></label>
        <div className="play-types">
          <button className={"play-card "+(getSaved("playType",null)==="solo"?"last-play":"")} onClick={()=>choosePlay("solo")}><span className="play-art solo-art" aria-hidden="true"><i/></span><div><strong>SOLO RIDE</strong><small>Race AI riders or explore alone.</small></div><b>↗</b></button>
          <button className={"play-card "+(getSaved("playType",null)==="team"?"last-play":"")} onClick={()=>choosePlay("team")}><span className="play-art team-art" aria-hidden="true"><i/><i/></span><div><strong>RIDE WITH FRIENDS</strong><small>Create or join a private room.</small></div><b>↗</b></button>
          <button className={"play-card public-card "+(getSaved("playType",null)==="public"?"last-play":"")} onClick={()=>choosePlay("public")}><span className="play-art public-art" aria-hidden="true"><svg viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="16" cy="16" r="12"/><ellipse cx="16" cy="16" rx="5.6" ry="12"/><path d="M4 16h24M6.6 9h18.8M6.6 23h18.8"/></svg></span><div><strong>PLAY ONLINE</strong><small>Match with random real riders.</small></div><b>↗</b></button>
        </div>
        <label className="field">Graphics<select value={quality} onChange={e=>setQuality(e.target.value)}><option value="low">Low · mobile</option><option value="medium">Balanced</option><option value="high">High</option></select></label>
      </>:<>
        <button className="back-link" disabled={busy} onClick={()=>{setPlayType(null);setError("")}}>← Back</button>
        <div className="menu-intro"><h1>{playType==="solo"?"Solo":playType==="public"?"Online":"Friends"} <span>ride.</span></h1><p>Welcome, {profile.name.trim()}. {playType==="public"?"Join a public city or compete with other riders.":"Set up your ride."}</p></div>
        <button className="garage-entry" onClick={()=>setGarageOpen(true)}><div><small>BIKE GARAGE · Cash {wallet.cash}</small><strong>{getBike(profile.bike).name}</strong><span>{BIKES.filter(b=>ownsBike(wallet,b.id)).length}/11 bikes owned · {getBike(profile.bike).top}/{getBike(profile.bike).boost} km/h</span></div><b>Garage →</b></button>
        <div className="setting-label">Courier livery · Cash {wallet.cash}</div>
        <div className="skins">{SKINS.map(s=><button key={s.id} className={"skin "+(s.id===profile.skin?"selected":"")} onClick={()=>selectSkin(s)}><i style={{background:s.color}}/><span>{s.name}{s.cost&&!wallet.unlocked.includes(s.id)?" · "+s.cost+" cash":""}</span></button>)}</div>
        {playType==="public"?<>
          {cityPicker}
          <div className="setting-label">Public game mode</div>
          <div className="public-modes">{[["rush","Street Rush","Race three quick personal deliveries."],["free","Free ride","Join a city instantly. Other riders can join at any time."],["race","Delivery race","Collect and deliver the parcel before other real players."],["hold","Parcel chase","Compete for the parcel with other real players."]].map(([id,title,desc])=><button key={id} aria-pressed={publicMode===id} className={publicMode===id?"selected":""} onClick={()=>setPublicMode(id)}><i aria-hidden="true"/><div><strong>{title}</strong><small>{desc}</small></div></button>)}</div>
          <p className="muted">Up to 10 real riders per room. Competitive modes wait for at least 2 players. Everyone uses the same city traffic.</p>
          <label className="field">Graphics<select value={quality} onChange={e=>setQuality(e.target.value)}><option value="low">Low · mobile</option><option value="medium">Balanced</option><option value="high">High</option></select></label>
          <button className="primary start" disabled={busy} onClick={()=>online("match")}>{busy?"CONNECTING…":"FIND ONLINE RIDERS"} <span>→</span></button>
        </>:<>
        <div className="setting-label">Game mode</div>
        <div className="mode-list mode-v5">{modes.map(m=><button className={(options.mode===m.id?"selected ":"")+(m.id==="rush"?"rush-option":"")} key={m.id} onClick={()=>updateOptions("mode",m.id)}><strong>{m.name}</strong><small>{m.desc}</small></button>)}</div>
        {cityPicker}
        <div className="route-row"><label className="field">City route<select value={options.route} onChange={e=>updateOptions("route",e.target.value)}><option value="random">Random delivery</option>{routesFor(options.city,options.mode).map(r=><option value={r.id} key={r.id}>{r.name}</option>)}</select></label><button className="secondary" disabled={options.route==="random"} onClick={()=>setRoutePreview(true)}>Preview</button></div>
        <div className="switches"><Toggle value={options.traffic} onChange={v=>updateOptions("traffic",v)} label="City traffic"/><Toggle value={options.night} onChange={v=>updateOptions("night",v)} label="Night ride"/></div>
        <div className="options-row"><label className="field">AI rivals<select disabled={options.mode==="free"} value={options.bots} onChange={e=>updateOptions("bots",Number(e.target.value))}>{[0,1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label><label className="field">Graphics<select value={quality} onChange={e=>setQuality(e.target.value)}><option value="low">Low · mobile</option><option value="medium">Balanced</option><option value="high">High</option></select></label></div>
        {playType==="solo"?<button className="primary start" onClick={startSolo}>PLAY SOLO <span>→</span></button>:<>
          <button className="primary start" disabled={busy} onClick={()=>online("create")}>CREATE FRIENDS ROOM <span>→</span></button>
          <div className="join-row"><input placeholder="ROOM CODE" aria-label="Room code" value={joinCode} maxLength={6} onChange={e=>setJoinCode(e.target.value.toUpperCase())}/><button disabled={busy||joinCode.length!==6} className="secondary" onClick={()=>online("join")}>Join room</button></div>
        </>}
        </>}
      </>}
      {error&&<p className="error" role="alert">{error}</p>}
    </section>}
    {view==="lobby"&&<section className="setup lobby">
      <div className="eyebrow">{room?.type==="public"?"PUBLIC MATCHMAKING":"PRIVATE ROOM"} · {getCity(room?.options.city).name.split(" · ")[0]}</div>
      <h1>{room?.type==="public"?"Finding":"Ride with"}<br/><span>{room?.type==="public"?"riders.":"friends."}</span></h1>
      {room?.type==="public"?<div className="match-status" role="status">
        <span className="match-pulse"/>
        <div><strong>{room.startsIn===null?"Waiting for riders…":room.startsIn>0?"Match starts in "+room.startsIn+"s":"Starting match…"}</strong>
        <small>{room.options.mode==="rush"?"Street Rush":room.options.mode==="race"?"Delivery race":"Parcel chase"} · {room.players.length>=2?"Ready to race":"At least 2 riders needed"}</small></div>
      </div>:<div className="room-code"><small>ROOM CODE</small><strong>{room?.code}</strong><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(new URL("?room="+room.code,location.href).href);showToast("Invite link copied");}catch{showToast("Share the code manually")}}}>Copy invite</button></div>}
      <h3>Riders · {room?.players.length||0}/{room?.capacity||6}</h3>
      <div className="player-list">{room?.players.map(p=><div key={p.id}><i style={{background:p.color}}/><span>{p.name}</span>{room.type==="private"&&room.host===p.id&&<small>HOST</small>}{p.id===playerId&&<small>YOU</small>}</div>)}</div>
      {room?.type==="public"?<p className="muted">Only real connected players appear here. New rooms open automatically as each fills.</p>:<>
      <p className="muted">Share the code with friends on the same game server. AI riders fill selected slots.</p>
      {room?.host===playerId?<button className="primary" onClick={beginRoom}>START RACE</button>:<p>Waiting for host to start…</p>}</>}
      <button className="secondary" onClick={leave}>{room?.type==="public"?"Cancel matchmaking":"Leave room"}</button>{error&&<p className="error">{error}</p>}
    </section>}
    {racing&&<>
      <div className="game-hud">
        <div className="objective"><span>{hud.options.mode==="free"?"EXPLORE":objective.toUpperCase()}</span><strong>{nav?.title||(own?.finishedAt!=null?"All orders delivered":"Explore the city")}</strong>{nav?.target&&<small>{nav.instruction} · {nav.remaining} m by road</small>}{hud.options.mode==="rush"&&<div className="job-progress" aria-label="Delivery progress">{Array.from({length:hud.route.jobs?.length||3},(_,i)=><i key={i} className={i<(own?.deliveries||0)?"complete":i===(own?.deliveries||0)?"active":""}>{i<(own?.deliveries||0)?"✓":i+1}</i>)}<b>{own?.deliveries||0}/{hud.route.jobs?.length||3} delivered</b></div>}{["race","rush"].includes(hud.options.mode)&&<div className="rank-hud"><b>{rank||1}/{hud.riders.length}</b><small>{rank>1?(hud.options.mode==="rush"&&(nearest?.deliveries||0)>(own?.deliveries||0)?"Chasing "+nearest?.name:Math.abs((holdRank[rank-1]?.remaining||0)-(nearest?.remaining||0))+" m gap"):"Leading"}</small></div>}<div className="earn-hud">Cash <b>{wallet.cash}</b>{wallet.combo>0&&<span> · ×{wallet.combo}</span>}</div>{onlineRoom&&<button className="online-count" onClick={()=>{resetInput();setPlayersOpen(true)}} aria-label="Show online riders"><i/>{hud.riders.filter(r=>!r.bot).length}/{onlineRoom.capacity} riders</button>}</div>
        {nav&&<div className="nav-card" style={{"--route-color":routeColor(nav.stage)}}><span className="nav-arrow">{navIcon[nav.turn]}</span><div><small>{nav.stage==="hold"?"PARCEL IN HAND":"FOLLOW THE "+(nav.stage==="drop"?"GREEN":nav.stage==="chase"?"ORANGE":"YELLOW")+" ROUTE"}</small><strong>{nav.instruction.replace(/ in \d+ m$/,"")}</strong>{nav.turn!=="hold"&&nav.turn!=="arrive"&&nav.turn!=="around"&&<b className="turn-distance">{nav.distance===0?"NOW":nav.distance+" m"}</b>}</div></div>}
        {hud.options.mode!=="free"&&<div className={"clock "+(hud.timeLeft<15?"urgent":"")}><small>{injury?"RECOVERY · TIME CREDIT":"TIME LEFT"}</small><strong>{formatTime(hud.timeLeft)}</strong></div>}
        <button type="button" className="mini-wrap" aria-label="Open full city map" onClick={()=>{resetInput();setMapOpen(true)}}><MiniMap g={hud} id={playerId} nav={nav}/><div className="map-legend">VIEW MAP ↗</div></button>
      </div>
      
      {reaction&&view==="race"&&<div className={"reaction-caption "+(reaction.major?"hard":"")} key={reaction.id}><span>{reaction.major?"BIG HIT":"STREET REACTION"}</span><b>“{reaction.name}”</b></div>}{stunt&&view==="race"&&<div className="stunt-feedback" key={stunt.id}><b>{stunt.label}</b><small>{stunt.sub}</small></div>}{view==="race"&&hud.elapsed<(hud.countdown||0)+5&&!paused&&<div className="control-guide" style={{opacity:Math.min(1,Math.max(0,((hud.countdown||0)+5-hud.elapsed)*1.8))}}>W / ↑ GO · S / ↓ BRAKE · A/D STEER · B HOLD BOOST · SHIFT / SPACE DRIFT · E BUMP · R RESET · P PAUSE</div>}
      {goFlash&&view==="race"&&<div className="go-flash">GO!</div>}
      {Math.abs(own?.speed||0)*3.6>80&&<div className="wind-lines" aria-hidden="true"/>}
      {celebrate&&<div className="delivery-celebrate" key={celebrate.id}><strong>{celebrate.text}</strong><b>{celebrate.sub}</b>{Array.from({length:24},(_,i)=><i key={i} style={{"--angle":i*15+"deg","--dist":80+i%5*23+"px",background:["#e7fa82","#ffb65c","#6bdece"][i%3]}}/>)}</div>}
      {startCount>0&&view==="race"&&<div className="race-countdown" role="status"><small>GET READY</small><strong>{startCount}</strong></div>}
      {signal&&signal.state!=="green"&&view==="race"&&!startCount&&<div className="signal-warning"><i className={signal.state}/><div><strong>{signal.state==="red"?"Red light ahead":"Amber light ahead"}</strong><small>{Math.round(signal.distance)} m · Slow down</small></div></div>}
      {injury&&view==="race"&&<div role="status" className="recovery"><span>COLLISION</span><strong>{injury==="fall"?"Rider down!":injury==="down"?"Recovering…":injury==="rise"?"Getting up…":injury==="walk"?"Walking to the bike…":injury==="lift"?"Lifting the bike…":"Back on the bike…"}</strong><div><i style={{width:Math.max(0,Math.min(100,(hud.elapsed-own.crash.start)/(own.crash.end-own.crash.start)*100))+"%"}}/></div></div>}
      <div className="drive-hud"><div className="speed-value">{Math.round(Math.abs(own?.speed||0)*3.6)}<small> km/h</small></div><div className="bike-limit">{hud.equalBikes?"FAIR RACE · ":""}{own?.boost>hud.elapsed?rideStats.boost:rideStats.top} km/h limit</div>{own?.drifting&&<div className="drift-label">DRIFT</div>}{own?.boost>hud.elapsed&&<div className="drift-label active-boost">BOOST ACTIVE</div>}<div className="speed-meter"><i style={{width:Math.min(100,Math.abs(own?.speed||0)/(own?.boost>hud.elapsed||Math.abs(own?.speed||0)>TOP_SPEED?BOOST_TOP_SPEED:TOP_SPEED)*100)+"%"}}/></div><div className="boost-label"><span>BOOST</span><span>{Math.round(own?.charge||0)}%</span></div><div className="boost-meter"><i style={{width:(own?.charge||0)+"%"}}/></div></div>
      <div className="ride-actions"><button className="icon-btn" onClick={()=>{cam.current=!cam.current;setCameraTight(cam.current)}}>{cameraTight?"Wide view":"Chase view"}</button><button className="icon-btn" onClick={()=>{resetPulse.current=.25}}>↻ Reset</button><button className="icon-btn" onClick={togglePause}>Ⅱ Pause</button></div>
      {hud.options.mode==="hold"&&<div className="held-score">Parcel held: {Math.floor(own?.held||0)}s</div>}
      {view==="race"&&!paused&&<div className="mobile-controls"><div className="steer-buttons">{control("left","Steer left","←")}{control("right","Steer right","→")}</div><div className="action-buttons">{control("bump","Bump rival","BUMP")}{control("boost","Boost","BOOST")}{control("drift","Drift","DRIFT")}{control("reverse","Brake or reverse","BRAKE")}{control("forward","Accelerator","GO",true)}</div></div>}
      {playersOpen&&<div className="modal-backdrop"><section className="modal"><div className="modal-title"><h2>Online riders</h2><button className="icon-btn" aria-label="Close riders" onClick={()=>setPlayersOpen(false)}>×</button></div><p>{onlineRoom?.type==="public"?"Public city":"Private room"} · {hud.riders.filter(r=>!r.bot).length}/{onlineRoom?.capacity||6} connected</p><div className="player-list">{hud.riders.filter(r=>!r.bot).map(r=><div key={r.id}><i style={{background:r.color}}/><span>{r.name}</span>{r.id===playerId&&<small>YOU</small>}<small>{Math.round(Math.abs(r.speed)*3.6)} km/h</small></div>)}</div><button className="primary" onClick={()=>setPlayersOpen(false)}>Back to ride</button></section></div>}
      {mapOpen&&<div className="modal-backdrop"><section className="modal map-modal"><div className="modal-title"><h2>City map</h2><button className="icon-btn" aria-label="Close map" onClick={()=>setMapOpen(false)}>×</button></div><div className="map-summary"><strong>{nav?.title||(own?.finishedAt!=null?"All orders delivered":"Explore the city")}</strong><span>{nav?.target?nav.remaining+" m via roads":(currentCity.x.length+currentCity.z.length)+" connected streets"}</span></div><MiniMap g={hud} id={playerId} nav={nav} large/><p className="muted">Lime arrow = you · Colored line = recommended route · Dot = target</p><button className="primary" onClick={()=>setMapOpen(false)}>Back to ride</button></section></div>}
      {paused&&view==="race"&&<div className="modal-backdrop"><section className="modal"><h2>Paused</h2><p>{modeRef.current==="online"&&onlineRoom?.type!=="solo"?"Online race continues for other players.":"Take a breather."}</p><button className="primary" onClick={togglePause}>Resume ride</button><button className="secondary" onClick={()=>setAudioOpen(true)}>Audio settings</button><button className="secondary" onClick={()=>{if(modeRef.current==="solo"||onlineRoom?.type==="solo")startSolo();else leave()}}>Return to {modeRef.current==="solo"?"start":"menu"}</button><button className="secondary" onClick={leave}>Exit ride</button></section></div>}
      {view==="result"&&<div className="modal-backdrop"><section className="modal result"><div className="eyebrow">RACE COMPLETE</div><h2>{hud.winner===playerId?(hud.options.mode==="hold"?"You win!":hud.options.mode==="rush"?"Rush champion!":"You delivered!"):winner?winner.name+" wins":"Time's up!"}</h2><p>{hud.options.mode==="hold"?"Parcel possession results":"Race completed in "+formatTime(own?.activeTime??hud.raceClock??0)}</p><div className="result-stats"><span>Position <b>{rank}/{hud.riders.length}</b></span><span>Deliveries <b>{own?.deliveries||0}{hud.options.mode==="rush"?"/"+hud.route.jobs.length:""}</b></span><span>Near misses <b>{own?.nearMisses||0}</b></span><span>Best streak <b>{own?.bestStreak||0}</b></span><span>Best time <b>{best?formatTime(best):"—"}</b></span><span>Earned <b>+{own?.earnings||0}</b></span><span>Total earned <b>{wallet.total}</b></span></div><div className="player-list">{holdRank.map((r,i)=><div key={r.id}><b>{i+1}</b><i style={{background:r.color}}/><span>{r.name}</span><small>{r.id===hud.winner?"WINNER":hud.options.mode==="hold"?Math.floor(r.held)+"s":hud.options.mode==="rush"?r.deliveries+"/"+hud.route.jobs.length+" jobs":""}</small></div>)}</div><button className="primary" onClick={rematch}>Rematch</button><button className="secondary" onClick={changeSetup}>Change setup</button><button className="secondary" onClick={leave}>Main menu</button></section></div>}
    </>}
    {accountOpen&&<div className="modal-backdrop"><section className="modal cloud-modal"><div className="modal-title"><h2>{signedIn?"Player account":authMode==="login"?"Sign in":"Create account"}</h2><button className="icon-btn" aria-label="Close account" onClick={()=>setAccountOpen(false)}>×</button></div>
      {!cloudEnabled&&<p className="error">Cloud server not configured. Run SETUP-CLOUD-WINDOWS.bat on the host. Guest mode still works.</p>}
      {!signedIn?<><div className="account-tabs"><button className={authMode==="login"?"selected":""} onClick={()=>setAuthMode("login")}>Sign in</button><button className={authMode==="signup"?"selected":""} onClick={()=>setAuthMode("signup")}>Create account</button></div>
       <form className="account-form" onSubmit={submitAuth}><label className="field">Email<input type="email" autoComplete="email" value={accountEmail} onChange={e=>setAccountEmail(e.target.value)} required/></label><label className="field">Password<input type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} minLength={6} value={accountPassword} onChange={e=>setAccountPassword(e.target.value)} required/></label><button className="primary" disabled={!cloudEnabled||accountBusy} type="submit">{accountBusy?"Please wait…":authMode==="login"?"Sign in":"Create account"}</button></form><p className="muted">Guest earnings are separate and cannot be imported as verified cash.</p></>:<>
       <p className="muted">{currentSession()?.email}</p>{cloudAccount?<><div className="garage-balance"><strong>{wallet.cash} cash</strong><small>{BIKES.filter(b=>ownsBike(wallet,b.id)).length}/11 bikes · lifetime {wallet.total}</small></div><form className="account-form" onSubmit={saveAccountProfile}><label className="field">Username<input value={accountUsername} onChange={e=>setAccountUsername(e.target.value)} maxLength={50} required/></label><label className="field">Rider name<input value={accountName} onChange={e=>setAccountName(e.target.value)} maxLength={20} required/></label><button className="primary" disabled={accountBusy}>Save profile</button></form><button className="secondary" onClick={showLeaders}>Leaderboard</button>
        {leaders&&<div className="cloud-leaders">{leaders.length?leaders.map((r,i)=><div key={r.username}><span>{i+1}. {r.username}</span><b>{r.total_earned} cash</b></div>):<p>No recorded races yet.</p>}</div>}</>:<button className="secondary" onClick={()=>loadAccount(true).catch(e=>setAccountMessage(e.message))}>Retry connection</button>}
       <button className="secondary" disabled={accountBusy} onClick={signOut}>Sign out · return to guest</button></>}
       {accountMessage&&<p role="status" className="cloud-message">{accountMessage}</p>}
    </section></div>}
    {garageOpen&&<BikeGarage wallet={wallet} selected={profile.bike} color={SKINS.find(s=>s.id===profile.skin)?.color} busy={accountBusy} signedIn={signedIn} onSelect={selectBike} onClose={()=>setGarageOpen(false)}/>}
    {routePreview&&<RoutePreview cityId={options.city} route={selectedRoute} onClose={()=>setRoutePreview(false)}/>}
    {networkError&&<div className="modal-backdrop connection-modal"><section className="modal"><h2>Disconnected</h2><p>{networkError}</p><button className="primary" onClick={leave}>Return to menu</button></section></div>}
    {toast&&<div role="status" className="toast">{toast}</div>}
    {audioOpen&&<AudioPanel audio={audio} files={files} setFiles={setFiles} mode={soundMode} setMode={changeSound} onClose={()=>setAudioOpen(false)}/>}
    {helpOpen&&<div className="modal-backdrop"><section className="modal"><div className="modal-title"><h2>How to play</h2><button className="icon-btn" onClick={()=>setHelpOpen(false)}>×</button></div><dl className="controls-list"><dt>W / ↑</dt><dd>Accelerate</dd><dt>S / ↓</dt><dd>Brake / reverse</dd><dt>A D / ← →</dt><dd>Steer</dd><dt>B (hold)</dt><dd>Turbo boost while accelerating</dd><dt>Shift / Space / F</dt><dd>Drift with steer</dd><dt>E</dt><dd>Bump nearby rival</dd><dt>R</dt><dd>Reset to road</dd><dt>V</dt><dd>Camera view</dd><dt>P / Esc</dt><dd>Pause</dd></dl><p className="muted">Phone: hold the on-screen controls. Follow the yellow arrows to the parcel. After pickup, follow the green arrows to the delivery point. Turn instructions and the full city map update as you ride. Hard collisions knock the rider off the bike; wait for the automatic remount. In Parcel Chase, keep the parcel longest to win.</p><button className="primary" onClick={()=>setHelpOpen(false)}>Got it</button></section></div>}
  </main>;
}
