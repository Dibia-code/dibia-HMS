const origin='https://dibia-staging-api.onrender.com'
export async function signIn(role:string,password:string,request=fetch){
  if(!/^[a-z_]+$/.test(role)||!password) throw Error('Enter training credentials')
  const options={redirect:'error',credentials:'omit',cache:'no-store'} as const
  const check=await request(origin+'/health',options)
  const health=await check.json()
  if(!check.ok||check.redirected||!health.ok||health.supabase?.host!=='luzrddnmoswktblalasm.supabase.co') throw Error('Staging unavailable')
  const response=await request(origin+'/auth/login',{...options,method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({identifier:role+'@staff.example.com',password})})
  if(!response.ok||response.redirected)throw Error('Login unavailable')
  const {user}=await response.json()
  if(user?.hospitalId!=='dibia_training_v1'||!Array.isArray(user.roles)||!user.roles.includes(role))throw Error('Training only')
  return role
}
