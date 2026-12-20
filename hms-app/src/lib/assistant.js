export async function requestGuide(remote,topic,language) {
  try {
    const response=await remote.request('/api/assistant/help',{
      method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(12000),
      body:JSON.stringify(topic==='follow'?{follow:true}:{topic,language})
    })
    if(response.ok) {
      const data=await response.json()
      if(typeof data.message==='string')return data.message
    }
    if(response.status===429)return 'Please wait a minute before asking again.'
  } catch { /* Keep account, network and service details out of the UI. */ }
  return 'Help is unavailable. You can continue working.'
}
