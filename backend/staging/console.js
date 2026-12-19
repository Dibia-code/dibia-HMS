// Staging-only browser sandbox. This login cannot authorize platform requests.
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'

export function samplePassword(seed,code) {
  return createHmac('sha256',seed).update(code).digest('base64url')+'!aB2'
}

export function mountTrainingConsole(app,seed,rateLimit) {
  const email='platform_super_admin@staff.example.com'
  const user={id:'training-console',name:'TEST Super Admin',email}
  const cookie='dibia_training_console'
  const options={secure:true,httpOnly:true,sameSite:'strict',path:'/'}
  const sessions=new Map()
  const ttl=30*60*1000
  app.post('/training-console/login',rateLimit,(req,res)=>{
    const actual=Buffer.from(String(req.body?.password||''))
    const expected=Buffer.from(samplePassword(seed,'platform_super_admin'))
    if(String(req.body?.email||'').trim().toLowerCase()!==email || actual.length!==expected.length ||
       !timingSafeEqual(actual,expected))return res.sendStatus(401)
    for(const [id,until] of sessions)if(until<=Date.now())sessions.delete(id)
    if(sessions.size>=32)return res.sendStatus(429)
    const id=randomBytes(32).toString('base64url')
    sessions.set(id,Date.now()+ttl)
    res.cookie(cookie,id,{...options,maxAge:ttl}).json({user})
  })
  app.get('/training-console/session',(req,res)=>{
    if(!(sessions.get(req.cookies[cookie])>Date.now()))return res.sendStatus(401)
    res.json({user})
  })
  app.post('/training-console/logout',(req,res)=>{
    sessions.delete(req.cookies[cookie])
    res.clearCookie(cookie,options).sendStatus(204)
  })
}
