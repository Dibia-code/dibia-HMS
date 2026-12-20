import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
for(const app of ['console-app','hms-app']) test(app+' displays the review draft and transfer disclosures',()=>{
 const notice=readFileSync(new URL('../../'+app+'/src/pages/PrivacyPolicy.jsx',import.meta.url),'utf8')
 for(const term of ['for lawyer review','i.ebbing Ltd','Oregon','us-west-2','Supabase','Vercel','Render','Nigeria Data Protection Act 2023','72 hours','Nigeria Data Protection Commission','retention','contact']) assert.ok(notice.includes(term),term)
 assert.doesNotMatch(notice,/Effective date/)
})
