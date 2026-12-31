import test from "node:test";
import assert from "node:assert/strict";
import { AudioCycle } from "../src/audio.js";
test("authorized clips play sequentially with wraparound and no overlap",()=>{
 const played=[];const previous=globalThis.Audio;
 globalThis.Audio=class {
   constructor(url){this.url=url;} play(){played.push(this.url);return Promise.resolve();} pause(){}
 };
 try{
 const a=new AudioCycle();a.clips=[{url:"clip-1"},{url:"clip-2"},{url:"clip-3"}];a.setMode("voices");
 for(let i=0;i<4;i++)a.collision();
 assert.deepEqual(played,["clip-1"]);
 a.current.onended();a.current.onended();a.current.onended();
 assert.deepEqual(played,["clip-1","clip-2","clip-3","clip-1"]);
 a.current.onended();assert.equal(a.current,null);
 }finally{globalThis.Audio=previous;}
});
