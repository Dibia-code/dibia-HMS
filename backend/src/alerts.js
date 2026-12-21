import {notification} from './shared/alerts.js'
export {notification}

// Private server adapter. Lookup must bind hospital, recipient, session and device.
// Forget must compare the observed token so it cannot remove a newer registration.
export function delivery({project,accessToken,lookup,forget,request=fetch}){
  if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) throw Error('Invalid messaging project')
  return async (recipient,event)=>{
    const copy=notification(event)
    const credential=await accessToken()
    if(!credential) throw Error('Messaging unavailable')
    const registration=await lookup(recipient)
    if(!registration?.token) return 'inactive'
    const {token,status}=registration
    if(status!=='approved'){
      await forget(recipient,token)
      return 'removed'
    }
    let response
    try{
      response=await request('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},
        body:JSON.stringify({message:{token,notification:copy}})
      })
    } catch {return 'retry'}
    if(response.ok) return 'accepted'
    if(response.status===404){
      const body=await response.json().catch(()=>null)
      if(body?.error?.details?.some(detail=>detail.errorCode==='UNREGISTERED')){
        await forget(recipient,token)
        return 'removed'
      }
    }
    return response.status>=500 || response.status===429?'retry':'failed'
  }
}
