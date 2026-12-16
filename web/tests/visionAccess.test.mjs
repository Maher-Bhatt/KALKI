import test from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { isLivePlanAllowed } from '../lib/liveToken.ts'
for (const name of ['vision','live-token']) {
 test(name + ' denies unpaid users before reading quota or calling a provider', async () => {
 const code=stripTypeScriptTypes(readFileSync(new URL('../app/api/desktop/ai/'+name+'/route.ts',import.meta.url),'utf8')).replace(/^import .*$/gm,'').replace('export async function','async function')
 for(const [plan,expected] of [[null,401],['free',403],['unknown',403],['pro',200],['ultra',200]]) {
 let quota=0,provider=0
 const ctx={Response,isLivePlanAllowed,desktopUser:()=>plan?'test':null,planOf:async()=>plan,rateLimit:async()=>null,geminiApiKeys:()=>['placeholder'],cloudAiConfigured:()=>true,after:()=>{},consumeQuota:async()=>{quota++;return {ok:true,quota:{}}},todayKey:()=>'',recordTokens:async()=>{},cloudVision:async()=>{provider++;return {content:'200',totalTokens:5,costMicroUsd:1}},mintGeminiLiveToken:async()=>{provider++;return {ok:true,token:'placeholder'}}}
 const post=runInNewContext(code+';POST',ctx)
 const res=await post(new Request('https://example.test/',{method:'POST',body:JSON.stringify({image:'YQ==',prompt:'read result'})}))
 assert.equal(res.status,expected);assert.equal(quota,expected===200?1:0);assert.equal(provider,quota)

 }
 })
}
