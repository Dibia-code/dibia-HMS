import {useEffect,useState} from 'react'
import {Linking,BackHandler,ScrollView,View,Text,Pressable,TextInput,StyleSheet} from 'react-native'
import {findCare,facilities} from './directory'

export default function Directory({onStaff,onCare,backLabel='Work · Staff sign-in'}:{onStaff:()=>void,onCare?:()=>void,backLabel?:string}){
 const [query,search]=useState('')
 const [type,filter]=useState('All')
 const [profile,open]=useState<typeof facilities[number]>()
 useEffect(()=>{
   if(!profile)return
   const sub=BackHandler.addEventListener('hardwareBackPress',()=>{open(undefined);return true})
   return ()=>sub.remove()
 },[profile])
 const rows=findCare(query,type)
 return <ScrollView key={profile?.[1]??'search'} keyboardShouldPersistTaps="handled" style={s.canvas}>
  <View style={s.header}>
   <Text style={s.brand}>DIBIA   /   TRAINING</Text>
   <Pressable accessibilityRole="link" style={s.action} onPress={()=>void Linking.openURL('tel:112').catch(()=>{})}><Text style={s.bold}>Emergency · Call 112</Text></Pressable>
   {onCare&&<Pressable accessibilityRole="button" style={s.action} onPress={onCare}><Text style={s.bold}>My Care · Get started</Text></Pressable>}
   <Text accessibilityRole="header" style={s.heading}>{profile?.[1]??'Find care in Lagos'}</Text>
   <Text style={s.notice}>Fictional listings and fees. No live availability or bookings.</Text>
   <Pressable accessibilityRole="button" style={s.action} onPress={profile?()=>open(undefined):onStaff}>
    <Text style={s.bold}>{profile?'Back to results':backLabel}</Text>
   </Pressable>
  </View>
  {profile?<View style={s.card}>
    <Text style={s.bold}>{profile[3]}, {profile[2]}</Text>
    <Text>{profile[4]}</Text>
    <Text style={s.bold}>Services and sample fees</Text>
    {profile[5].map(([label,price])=><Text key={label} style={s.line}>{label} · {price===null?'Ask facility':'₦'+price.toLocaleString('en-NG')}</Text>)}
   </View>:<View style={s.body}>
   <TextInput accessibilityLabel="Search facilities, services or areas" placeholder="Try ultrasound or Yaba" placeholderTextColor="#526365" autoCorrect={false} autoComplete="off" style={s.input} value={query} onChangeText={search}/>
   <View style={s.row}>{['All',...new Set(facilities.map(f=>f[0]))].map(label=>
    <Pressable key={label} accessibilityRole="button" accessibilityState={{selected:label===type}} style={[s.action,label===type&&s.chosen]} onPress={()=>filter(label)}>
     <Text style={s.bold}>{label}</Text>
    </Pressable>)}</View>
   <Text accessibilityLiveRegion="polite">{rows.length} {rows.length===1?'facility':'facilities'}</Text>
   {!rows.length&&<Pressable accessibilityRole="button" style={s.action} onPress={()=>{filter('All');search('')}}><Text>Clear search and filters</Text></Pressable>}
   {rows.map(f=><Pressable accessibilityRole="button" key={f[1]} style={s.card} onPress={()=>open(f)}>
    <Text style={s.meta}>{f[0].toUpperCase()}   /   {f[2]}</Text><Text style={s.facility}>{f[1]}</Text>
    <Text>{f[5].map(([label])=>label).join(' · ')}</Text><Text style={s.link}>View services and fees →</Text>
   </Pressable>)}
  </View>}
 </ScrollView>
}
const s=StyleSheet.create({
 canvas:{flex:1,backgroundColor:'#f2f7f4'},header:{backgroundColor:'#074744',padding:22,paddingTop:56,gap:12},
 heading:{color:'white',fontWeight:'700',fontSize:30},notice:{color:'white'},brand:{color:'#cff5d0',letterSpacing:2,fontWeight:'700'},
 action:{backgroundColor:'white',borderRadius:14,padding:12,minHeight:46,justifyContent:'center'},chosen:{backgroundColor:'#afe8cb'},
 body:{padding:16,gap:12,paddingBottom:56},row:{flexDirection:'row',flexWrap:'wrap',gap:6},
 input:{backgroundColor:'white',color:'#123f39',padding:14,borderRadius:12,fontSize:16},
 meta:{fontSize:12,color:'#34635e',fontWeight:'700',letterSpacing:0.6},
 facility:{color:'#102f33',fontSize:21,fontWeight:'700'},
 card:{padding:20,gap:10,borderRadius:18,backgroundColor:'white',borderWidth:1,borderColor:'#d6e6e3'},line:{paddingVertical:10},
 bold:{color:'#074744',fontWeight:'700',fontSize:16},link:{color:'#056154',fontWeight:'700',paddingTop:12,borderTopWidth:1,borderColor:'#deebe7'}
})
