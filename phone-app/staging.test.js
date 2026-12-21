const assert=require('node:assert/strict')
const test=require('node:test')
const {signIn}=require('./staging.ts')
test('a mismatched host or redirect stops before login',async()=>{
 for(const redirected of [true,false]){
  let calls=0
  await assert.rejects(signIn('nurse','fixture',async(url,opts)=>{
    calls++
    assert.equal(opts.body,undefined)
    return {ok:true,redirected,json:async()=>({ok:true,supabase:{host:'wrong.invalid'}})}
  }))
  assert.equal(calls,1)
 }
})
test('only the training tenant can open the nurse screen',async()=>{
 let hospitalId='other'
 const request=async(url,opts)=>{
   assert.equal(new URL(url).origin,'https://dibia-staging-api.onrender.com')
   assert.equal(opts.redirect,'error')
   return {ok:true,json:async()=>url.endsWith('/health')?{ok:true,supabase:{host:'luzrddnmoswktblalasm.supabase.co'}}:{user:{hospitalId,roles:['nurse']}}}
 }
 await assert.rejects(signIn('nurse','fixture',request))
 hospitalId='dibia_training_v1'
 assert.equal(await signIn('nurse','fixture',request),'nurse')
})
