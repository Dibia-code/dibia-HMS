// In-memory protocol rehearsal only. Directory entries represent approved leases.
import {CompactEncrypt,compactDecrypt,CompactSign,compactVerify} from 'jose'
const encode=value=>new TextEncoder().encode(JSON.stringify(value))
const decode=bytes=>JSON.parse(new TextDecoder().decode(bytes))
export const route=(type,wifi)=>wifi?'wifi':type==='image'?'wait':'bluetooth'

export function workstation(name,signingKey,decryptionKey,directory,clock){
  const pending=new Map(),records=new Map(),review=new Map(),seen=new Set()
  function peer(id){
    const entry=directory.get(id)
    if(!entry || !entry.facility || entry.facility!==directory.get(name)?.facility ||
       entry.status!=='approved' || !(entry.until>clock())) throw Error('Lease unavailable')
    return entry
  }
  return {
    pending,records,review,
    async save(to,change){
      const from=peer(name),recipient=peer(to)
      if(!change.id || pending.has(change.id) || !Number.isInteger(change.revision)) throw Error('Invalid change')
      const copy=structuredClone(change)
      const body=await new CompactEncrypt(encode(copy)).setProtectedHeader({alg:'ECDH-ES',enc:'A256GCM'}).encrypt(recipient.box)
      const envelope={body,to,from:name,facility:from.facility,until:Math.min(from.until,recipient.until,clock()+60)}
      const signature=await new CompactSign(encode(envelope)).setProtectedHeader({alg:'ES256'}).sign(signingKey)
      pending.set(change.id,copy)
      return {...envelope,signature,hops:0}
    },
    async receive(packet){
      const self=peer(name),sender=peer(packet.from)
      peer(packet.to)
      const {signature,hops,...envelope}=packet
      if(!Number.isInteger(hops)||hops<0||hops>3||envelope.facility!==self.facility||!(envelope.until>clock())) throw Error('Expired')
      const verified=await compactVerify(signature,sender.sign,{algorithms:['ES256']})
      if(JSON.stringify(decode(verified.payload))!==JSON.stringify(envelope))throw Error('Invalid envelope')
      if(seen.has(signature))return 'duplicate'
      if(name!==envelope.to){
        if(hops>=3)throw Error('Relay limit')
        seen.add(signature)
        return {...packet,hops:hops+1}
      }
      const {plaintext}=await compactDecrypt(envelope.body,decryptionKey,{keyManagementAlgorithms:['ECDH-ES'],contentEncryptionAlgorithms:['A256GCM']})
      const change=decode(plaintext)
      seen.add(signature)
      if(records.get(change.record)?.id===change.id)return 'duplicate'
      if(change.revision!==(records.get(change.record)?.revision||0)+1){
        review.set(change.id,change)
        return 'review'
      }
      records.set(change.record,change)
      return 'received'
    },
    async sync(send){
      for(const [id,op] of pending){
        peer(name)
        if(await send(structuredClone(op))!==id) break
        pending.delete(id)
      }
    }
  }
}
