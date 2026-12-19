import jwt from 'jsonwebtoken'
import { createPublicKey } from 'node:crypto'
const issuer = 'https://token.actions.githubusercontent.com'
export function approved(c) {
  return c.repository_id === '1419501138' && c.ref === 'refs/heads/main' && c.event_name === 'schedule' &&
    c.workflow_ref === 'Dibia-code/dibia-HMS/.github/workflows/staging-reset.yml@refs/heads/main'
}
export async function scheduled(token) {
  const header = jwt.decode(token, {complete:true})?.header
  if (header?.alg !== 'RS256' || !header.kid) return false
  const response = await fetch(issuer + '/.well-known/jwks', {signal:AbortSignal.timeout(5000)})
  const key = (await response.json()).keys.find(k => k.kid === header.kid && k.kty === 'RSA')
  if (!key) return false
  const verificationKey = createPublicKey({key,format:'jwk'})
  // RSA public key loaded from GitHub JWKS above, never a shared literal.
  // nosemgrep: javascript.jsonwebtoken.security.jwt-hardcode.hardcoded-jwt-secret
  return approved(jwt.verify(token, verificationKey, {
    algorithms:['RS256'], issuer, audience:'dibia-staging-reset', maxAge:'5m'
  }))
}
