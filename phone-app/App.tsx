import {allowScreenCaptureAsync,preventScreenCaptureAsync} from 'expo-screen-capture'
import Directory from './DirectoryScreen'
import TrainingVitals from './TrainingVitals'
import {signIn} from './staging'
import StaffAlerts from './StaffAlerts'
import MyCare from './MyCare'
import {useCallback,useEffect,useRef,useState} from 'react'
import {BackHandler,AppState,TextInput,Pressable, ScrollView, StyleSheet, Text, View} from 'react-native'
import {phoneTasks} from '@dibia/shared'

const roles = [
  ['nurse','Nurse'], ['doctor','Doctor'], ['laboratory_technician','Lab'],
  ['receptionist','Reception'], ['general_manager','Manager'],
]
export default function App(){
  const [personal,showPersonal]=useState(false)
  const exitCare=useCallback(()=>showPersonal(false),[])
  const [directory,showDirectory]=useState(true)
  const [role, selectRole] = useState('nurse')
  const tasks = phoneTasks({roles:[role]})
  const [password,setPassword]=useState('')
  const [active,setActive]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [help,setHelp]=useState(false)
  const [ready,setReady]=useState(false)
  const generation=useRef(0)
  useEffect(()=>{
    if(!help)return
    let active=true
    let frame=requestAnimationFrame(()=>{
      frame=requestAnimationFrame(async()=>{
        try {await allowScreenCaptureAsync('workspace')} catch { /* conservative fallback */ }
        if(active)setReady(true)
      })
    })
    return ()=>{active=false;cancelAnimationFrame(frame)}
  },[help])
  async function closeHelp(){
    setReady(false)
    try{
      await preventScreenCaptureAsync('workspace')
      setHelp(false)
    }catch{setReady(true)}
  }
  function lock(){
    generation.current++
    setActive(false);setBusy(false);setMessage('');setPassword('')
  }
  useEffect(()=>{
    const sub=AppState.addEventListener('change',state=>{if(state!=='active')lock()})
    return ()=>sub.remove()
  },[])
  useEffect(()=>{
    if(!active)return
    const timer=setTimeout(lock,5*60*1000)
    return ()=>clearTimeout(timer)
  },[active])
  async function enter(){
    const current=++generation.current
    setBusy(true);setMessage('Checking staging…');setPassword('')
    try {
      await signIn(role,password)
      if(current===generation.current){setActive(true);setMessage('')}
    } catch {if(current===generation.current)setMessage('Cannot sign in. Check staging availability and your training password.')}
    finally {if(current===generation.current)setBusy(false)}
  }
  useEffect(()=>{
    if(directory)return
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(busy)return true
      if(help){if(ready)void closeHelp();return true}
      if(active){lock();return true}
      lock();showDirectory(true);return true
    })
    return ()=>sub.remove()
  },[directory,busy,help,ready,active])
  if(personal)return <MyCare exit={exitCare}/>
  if(directory)return <Directory onCare={()=>showPersonal(true)} onStaff={()=>showDirectory(false)}/>
  if(help)return <ScrollView style={s.canvas} contentContainerStyle={[s.page,{paddingTop:64}]}>
    <Text style={s.brand}>DIBIA / TRAINING</Text>
    <Text style={s.title}>Getting started</Text>
    <Text style={s.info}>Choose your sample role and use its training password. Practise with invented information only. Ask your administrator if access fails.</Text>
    <Text style={s.info}>You may share this public guide. Sign-in, facility workspaces and records are private.</Text>
    <Pressable disabled={!ready} style={[s.tab,s.active]} onPress={closeHelp}><Text style={s.selected}>Back to protected sign-in</Text></Pressable>
  </ScrollView>
  return <View style={{flex:1,backgroundColor:'#075f58'}}>
    <Text style={{paddingTop:46,paddingBottom:14,textAlign:'center',fontWeight:'800',color:'white',letterSpacing:2}}>DIBIA  /  TRAINING</Text>
    <ScrollView style={s.canvas} keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
    {!active ? <>
    <Pressable disabled={busy} style={s.tab} onPress={()=>{lock();showDirectory(true)}}><Text style={s.label}>← Back to Find care</Text></Pressable>
    <Pressable disabled={busy} style={s.tab} onPress={()=>{lock();setHelp(true)}}><Text style={s.label}>Public help · shareable</Text></Pressable>
    <Text accessibilityRole="header"  style={s.title}>Staging sign-in</Text>
    <Text style={s.info}>Select a sample account. Only use fictional data.</Text>
    <View style={s.tabs}>{roles.map(([id,label])=>
      <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:role===id}}
        disabled={busy} onPress={()=>{lock();selectRole(id)}} style={[s.tab,id===role && s.active]}>
        <Text style={[s.label,id===role && s.selected]}>{label}</Text>
      </Pressable>)}</View>
    <Text style={s.info}>{role}@staff.example.com</Text>
    <TextInput placeholder="Training password" accessibilityLabel="Training password" secureTextEntry autoComplete="off" editable={!busy} value={password} onChangeText={setPassword} style={s.row}/>
    <Pressable disabled={busy||!password} style={[s.tab,s.active]} onPress={enter}><Text style={s.selected}>Sign in to staging</Text></Pressable>
    </> : <>
    <Pressable onPress={lock} style={s.tab}><Text style={s.label}>← Sign out and go back</Text></Pressable>
    <Text style={s.section} accessibilityLiveRegion="polite">{roles.find(r=>r[0]===role)?.[1]} · {tasks.length} tasks</Text>
    {role==='nurse' && <TrainingVitals/>}
    {tasks.map((task,index)=><View style={s.row} key={task}>
      <Text style={s.brand}>{String(index+1).padStart(2,'0')}</Text>
      <Text style={s.task}>{task}</Text>
    </View>)}
    <StaffAlerts key={role} role={role}/>
    </>}
    <Text accessibilityLiveRegion="polite" style={s.info}>{message}</Text>
  </ScrollView></View>
}
const s=StyleSheet.create({
  canvas:{backgroundColor:'#f3f8f6'},page:{paddingTop:22,paddingBottom:56,paddingHorizontal:22,maxWidth:660,width:'100%',alignSelf:'center'},
  brand:{fontSize:13,fontWeight:'700',letterSpacing:1.4,color:'#096660'},
  title:{fontSize:34,fontWeight:'700',color:'#133833',marginTop:18},
  info:{fontSize:16,lineHeight:24,color:'#425952',marginVertical:12},
  tabs:{flexDirection:'row',flexWrap:'wrap',gap:8,marginVertical:12},
  tab:{backgroundColor:'#dfede7',borderRadius:24,paddingHorizontal:17,minHeight:48,justifyContent:'center'},
  active:{backgroundColor:'#075f58'},label:{fontWeight:'600',color:'#18433d',fontSize:16},selected:{color:'white'},
  section:{fontWeight:'600',fontSize:17,color:'#2b514b',marginVertical:16},
  row:{flexDirection:'row',alignItems:'center',padding:18,backgroundColor:'white',borderRadius:12,marginBottom:8,gap:16},
  task:{fontSize:18,color:'#142f2d',flexShrink:1}
})
