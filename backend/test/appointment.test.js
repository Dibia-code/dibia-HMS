import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkBooking,reminder} from '../src/shared/appointment.js'
const row={id:'one',status:'scheduled',revision:1,scheduledAt:'2031-01-06T09:00:00.000Z',patientId:'p',clinicianId:'d',departmentId:'sensitive'}
test('Lagos appointment limits, moves, attendance and neutral SMS',()=>{
 const policy={days:[1],limit:1}
 const now=Date.parse('2031-01-05')
 assert.doesNotThrow(()=>checkBooking(null,row,policy,[],now))
 assert.throws(()=>checkBooking(null,row,{...policy,days:[2]},[],now))
 assert.throws(()=>checkBooking(null,row,policy,[{...row,id:'two',patientId:'q',scheduledAt:'2031-01-06T11:00:00Z'}],now))
 assert.throws(()=>checkBooking(row,{...row,revision:2,status:'missed'},policy,[],now))
 assert.doesNotThrow(()=>checkBooking(row,{...row,revision:2,status:'cancelled'},policy,[],now))
 assert.doesNotThrow(()=>checkBooking(row,{...row,revision:2,status:'arrived',visitId:'v'},policy,[],Date.parse(row.scheduledAt)))
 assert.doesNotMatch(reminder(row),/sensitive|clinic|diagnosis/i)
})
