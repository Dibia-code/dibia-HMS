import {useEffect,useState} from 'react'
import {Text,TextInput,View} from 'react-native'
import * as SQL from 'expo-sqlite'
import * as Store from 'expo-secure-store'
import {getRandomBytesAsync,randomUUID} from 'expo-crypto'
import {pressureCategory} from '@dibia/shared'
import {openDrafts} from './offline'

async function open(){
  const db=SQL.openDatabaseSync('training.db')
  try {
    if(!db.getFirstSync<{cipher_version:string}>('PRAGMA cipher_version')?.cipher_version) throw Error('Encrypted build required')
    const alias='dibia.training.database.v1'
    let key=await Store.getItemAsync(alias)
    if(!key){
      key=Array.from(await getRandomBytesAsync(32),b=>b.toString(16).padStart(2,'0')).join('')
      await Store.setItemAsync(alias,key,{keychainAccessible:Store.WHEN_UNLOCKED_THIS_DEVICE_ONLY})
    }
    if(!/^[a-f0-9]{64}$/.test(key)) throw Error('Invalid key')
    db.execSync(`PRAGMA key = "x'${key}'"`)
    return openDrafts(db,'training.nurse',randomUUID)
  } catch(error) { db.closeSync(); throw error }
}
let opening:ReturnType<typeof open>|undefined
export default function TrainingVitals(){
  const [repo,setRepo]=useState<Awaited<ReturnType<typeof open>>>()
  const [values,setValues]=useState<Record<string,string>>({})
  const [message,setMessage]=useState('Opening secure storage…')
  useEffect(()=>{
    let active=true
    opening??=open()
    opening.then(store=>{
      if(!active) return
      setValues(store.read('fictional-adult'))
      setRepo(store)
    }).catch(()=>{opening=undefined;if(active)setMessage('Encrypted development build required. Entry locked.')})
    return ()=>{active=false}
  },[])
  if(!repo) return <Text>{message}</Text>
  const {systolic,diastolic}=values
  return <View style={{gap:8,paddingVertical:16}}>
    <Text style={{fontWeight:'700'}}>Training · Fictional adult · No real data</Text>
    {['systolic','diastolic','pulse'].map(field=><View key={field}>
      <Text>{field==='pulse'?'Pulse (bpm)':field==='systolic'?'Systolic (mmHg)':'Diastolic (mmHg)'}</Text>
      <TextInput accessibilityLabel={field} inputMode="numeric" maxLength={3} value={values[field]||''}
        style={{backgroundColor:'white',padding:12,fontSize:18}} onChangeText={v=>{
          if(!/^\d{0,3}$/.test(v))return
          try {repo.edit('fictional-adult',field,v);setValues({...values,[field]:v})}
          catch {setRepo(undefined);setMessage('Save failed. Entry locked.')}
        }}/>
    </View>)}
    {systolic && diastolic && <Text>{String(pressureCategory({systolic:+systolic,diastolic:+diastolic,age:30,pregnant:false}))}</Text>}
    <Text>Offline training · {repo.pending()} fields saved locally · Never synced</Text>
    <Text>Needs connection for device approval, confirming payment or sharing between hospitals.</Text>
  </View>
}
