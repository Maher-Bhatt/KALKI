import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attempt, confirmed, requestSequence } from '../src/shared/deskRequests.ts'
import { exportExample, reviewPair, safeExample } from '../src/shared/trainingExample.ts'

test('save requires transport and domain success', async () => {
  assert.equal(confirmed({ok:true,data:{ok:true}}),true)
  for(const result of [{ok:true,data:{}},{ok:true,data:{ok:false}},{ok:false,data:{ok:true}},
    await attempt(Promise.reject(new Error('offline')))]) assert.equal(confirmed(result),false)
})

test('older data cannot replace a current filter or a cancelled request', () => {
  const seq=requestSequence()
  const old=seq.begin()
  const next=seq.begin()
  assert.ok(!old() && next())
  seq.cancel()
  assert.ok(!next())
})

const prompt={role:'user',content:'How many hours in a day?',done:true}
const answer={role:'assistant',content:'Twenty four hours.',done:true,reviewable:true}
test('no enrollment from history, failed turns, tool output or multi-turn context', () => {
  assert.ok(reviewPair([prompt,answer]))
  assert.equal(reviewPair([prompt,answer,prompt,answer]),null)
  for(const patch of [{tools:[{}]},{failed:true},{error:'offline'},{done:false},{reviewable:false}])
    assert.equal(reviewPair([prompt,{...answer,...patch}]),null)
  assert.equal(exportExample(prompt.content,answer.content,false),null)
  const result=exportExample(prompt.content,answer.content,true)
  assert.deepEqual(result?.messages.map(m=>m.role),['user','assistant'])
  assert.deepEqual(Object.keys(result || {}).sort(),['approvedAt','messages','receipt','schema','scope'])
})

test('the final edited pair is checked again',()=>{
  for(const text of ['name@example.invalid','123-456-789','a'.repeat(2001),'my secret is here',
    'https://example.invalid/','１２３４５６','C:\\private\\notes','/home/test/notes','an attachment']){
    assert.ok(!safeExample(text))
    assert.equal(exportExample(prompt.content,text,true),null)
  }
})
