import {useState} from 'react'
import {Button,Text,View} from 'react-native'
import {useAudioPlayer} from 'expo-audio'
import * as Store from 'expo-secure-store'
import {staffAlert} from '@dibia/shared'

export default function StaffAlerts({role}:{role:string}){
  const key='training.urgent.'+role
  const [urgent,setUrgent]=useState(()=>Store.getItem(key)==='1')
  const [other,setOther]=useState('')
  const [decision,setDecision]=useState('')
  const sound=useAudioPlayer(require('./urgent.wav'))
  function simulate(kind:string){
    const alert=staffAlert(kind)
    setDecision('')
    if(alert.persistent){
      Store.setItem(key,'1')
      setUrgent(true)
      if(alert.sound)void sound.seekTo(0).then(()=>sound.play()).catch(()=>setDecision('Sound unavailable'))
    }else setOther(kind)
  }
  return <View style={{gap:10,paddingTop:12}}>
    <Text>TRAINING · Simulated staff alerts</Text>
    {['critical','approval','payment'].map(k=><Button key={k} title={'Simulate '+staffAlert(k).grade} onPress={()=>simulate(k)}/>)}
    {[urgent?'critical':'',other].filter(Boolean).map(kind=>{
      const item=staffAlert(kind)
      return <View key={kind} style={{padding:12,backgroundColor:item.sound?'#ffe3db':'white'}}>
        <Text accessibilityLiveRegion={item.sound?'assertive':'polite'}>{item.grade} · {item.body}</Text>
        {item.buttons.map(label=><Button key={label} title={label} onPress={()=>{
          if(item.persistent){Store.deleteItemAsync(key).then(()=>setUrgent(false)).catch(()=>setDecision('Retry acknowledgement'))}
          else {setOther('');setDecision('Simulation · '+label)}
        }}/>)}
      </View>
    })}
    <Text>{decision}</Text>
  </View>
}
