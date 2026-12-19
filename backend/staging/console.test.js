import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import express from 'express'
import cookieParser from 'cookie-parser'
import {mountTrainingConsole,samplePassword} from './console.js'

test('staging console authenticates only its own account and never issues a platform access token',async t=>{
 const seed=randomBytes(32)
 const app=express()
 app.use(express.json(),cookieParser())
 mountTrainingConsole(app,seed,(_req,_res,next)=>next())
 const server=app.listen(0,'127.0.0.1')
 t.after(()=>server.close())
 await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port+'/training-console/'
 const signIn=(code)=>fetch(base+'login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'platform_super_admin@staff.example.com',password:samplePassword(seed,code)})})
 assert.equal((await signIn('super_admin')).status,401)
 const result=await signIn('platform_super_admin')
 assert.equal(result.status,200)
 assert.equal((await result.json()).accessToken,undefined)
 const headers={cookie:result.headers.get('set-cookie').split(';')[0]}
 assert.equal((await fetch(base+'session',{headers})).status,200)
 await fetch(base+'logout',{headers,method:'POST'})
 assert.equal((await fetch(base+'session',{headers})).status,401)
 assert.equal((await fetch('http://127.0.0.1:'+server.address().port+'/platform/tenants',{headers})).status,404)
})
