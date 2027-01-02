import {useAuth} from '@/auth/AuthContext'
import {useHospital} from '@/hooks/useHospital'
import {hmsBackendAuthEnabled} from '@/lib/runtimeMode'
import {visibleNav} from './nav'
import {duties} from './duties'
export function useDuties(){
  const {can,user}=useAuth()
  const {config}=useHospital()
  const sections=visibleNav(can,user?.moduleCodes,hmsBackendAuthEnabled(),config.pharmacyCollectPayments,user?.roles||[],user?.hospitalId)
  return duties(sections,user?.roles)
}
