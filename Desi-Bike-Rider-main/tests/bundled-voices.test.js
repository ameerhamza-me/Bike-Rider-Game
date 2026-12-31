import test from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { AudioCycle } from "../src/audio.js";
import { BUILTIN_VOICES,NEW_VOICES,LEGACY_VOICES } from "../src/voiceLibrary.js";
test("60 original audio assets packaged; 24 new reactions on by default, legacy optional",()=>{
  assert.equal(BUILTIN_VOICES.length,60);assert.equal(NEW_VOICES.length,24);assert.equal(LEGACY_VOICES.length,36);
  assert.equal(new Set(BUILTIN_VOICES.map(c=>c.url)).size,60);
  for(const c of BUILTIN_VOICES)assert.ok(statSync(new URL("../public"+c.url,import.meta.url)).size>1000);
  const audio=new AudioCycle();assert.equal(audio.mode,"voices");assert.equal(audio.clips.length,24);
  assert.equal(audio.restoreBuiltins("all").length,60);assert.equal(audio.restoreBuiltins("legacy").length,36);
});
test("complete new voice pack loops in order; all pack also wraps",()=>{
  const previous=globalThis.Audio,played=[];
  globalThis.Audio=class{
    constructor(url){this.url=url;} play(){played.push(this.url);return Promise.resolve();} pause(){}
  };
  try{
    for(const [pack,clips] of [["new",NEW_VOICES],["all",BUILTIN_VOICES]]){
      played.length=0;const a=new AudioCycle();a.restoreBuiltins(pack);
      for(let i=0;i<clips.length+1;i++)a.collision();
      for(let i=0;i<clips.length+1;i++)a.current.onended();
      assert.deepEqual(played,[...clips.map(c=>c.url),clips[0].url]);assert.equal(a.queue,0);assert.equal(a.current,null);
    }
  }finally{globalThis.Audio=previous;}
});
