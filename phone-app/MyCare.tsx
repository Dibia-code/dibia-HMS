import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRef } from 'react'
import { useEffect, useState } from 'react'
import {
  AppState,
  BackHandler,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  StyleSheet,
} from 'react-native'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { randomUUID, getRandomValues } from 'expo-crypto'
import { toQR } from 'toqr'
import { nextStep, dailyGoals, consoleLogin } from '@dibia/shared'
import { trainingClaim, sampleMember } from '@dibia/shared/careTraining.js'
import Directory from './DirectoryScreen'

const tabs = ['Today', 'My Health', 'Find Care', 'Records', 'Me']
const admin = consoleLogin(process.env.EXPO_PUBLIC_CARE_CONSOLE_ORIGIN)
function Button({
  label,
  onPress,
  primary = false,
}: {
  label: string
  onPress: () => void
  primary?: boolean
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[s.button, primary && s.primary]}>
      <Text style={[s.label, primary && s.white]}>{label}</Text>
    </Pressable>
  )
}
function StationCamera(){
  const [permission,ask]=useCameraPermissions()
  const [open,set]=useState(false)
  const [notice,say]=useState('')
  const busy=useRef(false)
  useEffect(()=>{
    const sub=AppState.addEventListener('change',state=>{if(state!=='active')set(false)})
    return ()=>sub.remove()
  },[])
  return <View>
    <Button label={open?'Close scanner':'Scan a facility QR'} onPress={async()=>{
      if(open){set(false);return}
      busy.current=false
      say('')
      if(permission?.granted || (await ask()).granted)set(true)
      else say('Allow camera access in Settings or use the code below.')
    }}/>
    {open&&<CameraView style={{height:260}} facing="back" barcodeScannerSettings={{barcodeTypes:['qr']}}
      onBarcodeScanned={({data})=>{
        if(busy.current)return
        if(!/^https:\/\/(?:dibia-workflow-review\.)?dibia-pilot\.pages\.dev\/demo\/care\?station=[A-Za-z]+&desk=[A-Za-z0-9%._/-]+$/.test(data)){
          say('Use the Dibia Cloudflare preview station code.');return
        }
        busy.current=true
        set(false)
        Linking.openURL(data).catch(()=>say('Could not open the station.'))
      }}/>}
    {!!notice&&<Text>{notice}</Text>}
  </View>
}
function Ticket() {
  const [value, set] = useState('')
  useEffect(() => {
    if (value) {
      const t = setTimeout(() => set(''), 60000)
      return () => clearTimeout(t)
    }
  }, [value])
  if (!value) return <Button label="Show sample QR" onPress={() => set('TEST-' + randomUUID())} />
  const data = toQR(value),
    side = Math.sqrt(data.length)
  return (
    <View>
      <View
        accessibilityLabel="Temporary sample QR"
        style={{ padding: 20, alignSelf: 'center', backgroundColor: 'white' }}
      >
        {Array.from({ length: side }, (_, y) => (
          <View key={y} style={{ flexDirection: 'row' }}>
            {Array.from({ length: side }, (_, x) => (
              <View
                key={x}
                style={{ width: 5, height: 5, backgroundColor: data[y * side + x] ? 'black' : 'white' }}
              />
            ))}
          </View>
        ))}
      </View>
      <Button label="Hide code" onPress={() => set('')} />
    </View>
  )
}
export default function MyCare({ exit }: { exit: () => void }) {
  usePreventScreenCapture('personal-care')
  const [page, go] = useState('start'),
    [name, setName] = useState('Ada'),
    [number, setNumber] = useState('')
  const [entered, type] = useState(''),
    [dob, date] = useState(''),
    [error, show] = useState('')
  const [goal, choose] = useState(''),
    [done, mark] = useState(false)
  const [code] = useState(() => String(100000 + (getRandomValues(new Uint32Array(1))[0] % 900000)))
  const [verify] = useState(() => trainingClaim(code))
  const linked = number === sampleMember.number
  const [title, detail] = nextStep(linked ? { status: 'at_cashier' } : undefined, linked ? 5600 : null)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') exit()
    })
    const timer = setTimeout(exit, 300000)
    return () => {
      sub.remove()
      clearTimeout(timer)
    }
  }, [exit])
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page === 'start' || page === 'Today' || page === 'confirm') exit()
      else go(number ? 'Today' : 'start')
      return true
    })
    return () => sub.remove()
  }, [exit, page, number])
  const button = (label: string, p: string, primary = false) => (
    <Button key={label} label={label} primary={primary} onPress={() => go(p)} />
  )
  if (page === 'Find Care') return <Directory onStaff={() => go('Today')} backLabel="Back to My Care" />
  return (
    <ScrollView
      key={page}
      style={s.bg}
      contentContainerStyle={s.wrap}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={s.brand}>Dibia / MY CARE · TRAINING</Text>
      <Text accessibilityRole="header" style={s.title}>
        {page === 'confirm'
          ? 'Review your link'
          : page === 'start'
            ? 'Take care of you, every day.'
            : page === 'Today'
              ? 'Hello, ' + name.split(' ')[0]
              : page}
      </Text>
      <View style={s.card}>
        {page === 'start' && (
          <>
            <Text style={s.copy}>
              Fictional accounts only. Your practice session clears after five minutes or when you leave.
            </Text>
            <StationCamera/>
            {button('I have a hospital code', 'Link record', true)}
            {button('Create a personal account', 'Create account')}
            {button('Help at Reception', 'Help')}
            <Button label="Back to Find care" onPress={exit} />
          </>
        )}
        {page === 'Help' && (
          <>
            <Text style={s.copy}>
              Ask Reception to look up your existing file and check your identity in person. You can
              still get care without your phone or card.
            </Text>
            {button('Back', 'start')}
          </>
        )}
        {page === 'Link record' && (
          <>
            <Text style={s.copy}>
              Practise with code {code} and date 1988-04-12. The identity check is simulated.
            </Text>
            <TextInput
              accessibilityLabel="Reception code"
              keyboardType="number-pad"
              placeholder="Reception code"
              value={entered}
              onChangeText={type}
              style={s.input}
              maxLength={6}
            />
            <TextInput
              accessibilityLabel="Date of birth"
              placeholder="YYYY-MM-DD"
              value={dob}
              onChangeText={date}
              style={s.input}
              maxLength={10}
            />
            {!!error && <Text accessibilityLiveRegion="polite">{error}</Text>}
            <Button
              primary
              label="Verify and review link"
              onPress={() =>
                verify(entered, dob)
                  ? go('confirm')
                  : show('Check both entries or leave and try a new code.')
              }
            />
            {button('Cancel', 'start')}
          </>
        )}
        {page === 'confirm' && (
          <>
            <Text style={s.copy}>
              Show Demo Hospital visit and payment updates in this training session?
            </Text>
            <Button
              primary
              label="Link my record"
              onPress={() => {
                setName(sampleMember.name)
                setNumber(sampleMember.number)
                go('My Dibia Card')
              }}
            />
            <Button label="Decline" onPress={exit} />
          </>
        )}
        {page === 'Create account' && (
          <>
            <Text style={s.copy}>
              Use a fictional first name. Contact verification is simulated for ada@example.org.
            </Text>
            <TextInput
              style={s.input}
              accessibilityLabel="First name"
              autoComplete="off"
              value={name}
              maxLength={40}
              onChangeText={setName}
            />
            <Button
              primary
              label="Verify sample email"
              onPress={() => {
                if (name.trim()) {
                  setName(name.trim())
                  setNumber('TEST-' + randomUUID().slice(0, 8))
                  go('My Dibia Card')
                }
              }}
            />
            {button('Cancel', 'start')}
          </>
        )}
        {page === 'My Dibia Card' && (
          <>
            <Text style={s.label}>
              {name} · {number}
            </Text>
            <Ticket />
            <Text style={s.copy}>
              {linked ? 'Demo Hospital' : 'No linked facilities'} · Sample QR expires from view in one
              minute. It grants no access.
            </Text>
            {button('Go to Today', 'Today', true)}
          </>
        )}
        {page === 'Today' && (
          <>
            <Text style={s.brand}>YOUR NEXT STEP</Text>
            <Text style={s.heading}>{!linked && goal ? (done ? 'Goal completed' : goal) : title}</Text>
            <Text style={s.copy}>{linked || !goal ? detail : 'Your own goal for today'}</Text>
            {button('My Dibia Card', 'My Dibia Card', true)}
            {goal ? (
              <Button label={(done ? 'Undo · ' : 'Mark done · ') + goal} onPress={() => mark(!done)} />
            ) : (
              button('Choose a daily goal', 'My Health')
            )}
          </>
        )}
        {page === 'My Health' &&
          dailyGoals.map((g) => (
            <Button
              key={g}
              label={g}
              onPress={() => {
                choose(g)
                mark(false)
                go('Today')
              }}
            />
          ))}
        {page === 'Records' && (
          <Text style={s.copy}>
            {linked
              ? 'Demo Hospital · 2 sample visits · 1 TEST receipt. Ask Reception for approved documents.'
              : 'No linked visits yet.'}
          </Text>
        )}
        {page === 'Me' && (
          <>
            <Text style={s.copy}>{name} · No automatic sharing with family contacts.</Text>
            {button('My Dibia Card', 'My Dibia Card')}
          </>
        )}
      </View>
      {!!number && <View style={s.tabs}>{tabs.map((t) => button(t, t, t === page))}</View>}
      <Button
        label="Emergency · Call 112"
        onPress={() => void Linking.openURL('tel:112').catch(() => show('Dial 112 on a phone.'))}
      />
      <Button label={number ? 'Sign out' : 'Leave My Care'} onPress={exit} />
      {!number && page === 'start' && admin && (
        <Button
          label="Super Admin · Separate sign-in"
          onPress={() => {
            exit()
            void Linking.openURL(admin).catch(() => {})
          }}
        />
      )}
    </ScrollView>
  )
}
const s = StyleSheet.create({
  bg: { backgroundColor: '#f7f6ee' },
  wrap: {
    paddingHorizontal: 20,
    paddingTop: 58,
    paddingBottom: 44,
    gap: 14,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  brand: { color: '#16614e', fontWeight: '800', letterSpacing: 1.2 },
  title: { fontSize: 36, fontWeight: '600', color: '#163f37' },
  card: { backgroundColor: '#fffef9', borderRadius: 26, padding: 20, gap: 14 },
  heading: { color: '#163f37', fontSize: 24, fontWeight: '600' },
  copy: { fontSize: 16, lineHeight: 24, color: '#405e55' },
  button: {
    minHeight: 50,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#e1efe6',
    borderRadius: 16,
  },
  label: { fontSize: 16, textAlign: 'center', fontWeight: '600', color: '#164e43' },
  primary: { backgroundColor: '#116650' },
  white: { color: 'white' },
  input: {
    borderWidth: 1,
    borderColor: '#819c92',
    borderRadius: 12,
    fontSize: 17,
    padding: 14,
    color: '#153f37',
  },
  tabs: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
})
