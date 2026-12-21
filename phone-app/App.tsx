import TrainingVitals from './TrainingVitals'
import {useState} from 'react'
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native'
import {phoneTasks} from '@dibia/shared'

const roles = [
  ['nurse','Nurse'], ['doctor','Doctor'], ['laboratory_technician','Lab'],
  ['receptionist','Reception'], ['general_manager','Manager'],
]
export default function App(){
  const [role, selectRole] = useState('nurse')
  const tasks = phoneTasks({roles:[role]})
  return <ScrollView style={s.canvas} contentContainerStyle={s.page}>
    <Text style={s.brand}>DIBIA    /    TRAINING</Text>
    <Text accessibilityRole="header" style={s.title}>Shift preview</Text>
    <Text style={s.info}>Explore the tasks for each role. No sign-in or patient records are connected.</Text>
    <View style={s.tabs}>{roles.map(([id,label])=>
      <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:role===id}}
        onPress={()=>selectRole(id)} style={[s.tab,id===role && s.active]}>
        <Text style={[s.label,id===role && s.selected]}>{label}</Text>
      </Pressable>)}</View>
    <Text style={s.section} accessibilityLiveRegion="polite">{roles.find(r=>r[0]===role)?.[1]} · {tasks.length} tasks</Text>
    {role==='nurse' && <TrainingVitals/>}
    {tasks.map((task,index)=><View style={s.row} key={task}>
      <Text style={s.brand}>{String(index+1).padStart(2,'0')}</Text>
      <Text style={s.task}>{task}</Text>
    </View>)}
  </ScrollView>
}
const s=StyleSheet.create({
  canvas:{backgroundColor:'#f3f8f6'},page:{paddingTop:64,paddingBottom:56,paddingHorizontal:22,maxWidth:660,width:'100%',alignSelf:'center'},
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
