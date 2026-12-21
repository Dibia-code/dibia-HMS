import {gzipSync,strToU8} from 'fflate'

interface Store {
  execSync(sql:string):void
  runSync(sql:string,...params:(string|number)[]):unknown
  getAllSync<T>(sql:string,...params:(string|number)[]):T[]
}
type Lease={scope:string,approved:boolean,verified:number,expires:number}
export function offlineAllowed(lease:Lease|null,scope:string,now:number){
  return !!scope && !!lease && lease.approved && lease.scope===scope &&
    now>=lease.verified && now<Math.min(lease.expires,lease.verified+8*3600000)
}
type Entry={id:string,record:string,field:string,value:string,edited:number}
export function openDrafts(db:Store,scope:string,uuid:()=>string) {
  if(!scope) throw Error('Account required')
  db.execSync(`CREATE TABLE IF NOT EXISTS drafts (
    scope TEXT NOT NULL, record TEXT NOT NULL, field TEXT NOT NULL, value TEXT NOT NULL,
    edited INTEGER NOT NULL, id TEXT NOT NULL UNIQUE, sent INTEGER,
    PRIMARY KEY(scope,record,field))`)
  let sending=false
  return {
    edit(record:string,field:string,value:string,now=Date.now()){
      db.runSync(`INSERT INTO drafts(scope,record,field,value,edited,id) VALUES (?,?,?,?,?,?)
        ON CONFLICT(scope,record,field) DO UPDATE SET value=excluded.value,
        edited=excluded.edited,id=excluded.id,sent=NULL`,scope,record,field,value,now,uuid())
    },
    read(record:string):Record<string,string>{
      return Object.fromEntries(db.getAllSync<Entry>('SELECT field,value FROM drafts WHERE scope=? AND record=?',scope,record).map(e=>[e.field,e.value]))
    },
    pending(){
      return db.getAllSync<{n:number}>('SELECT count(*) n FROM drafts WHERE scope=? AND sent IS NULL',scope)[0].n
    },
    lastSync(){
      return db.getAllSync<{at:number|null}>('SELECT max(sent) AS at FROM drafts WHERE scope=?',scope)[0].at
    },
    expire(before:number){
      db.runSync('DELETE FROM drafts WHERE scope=? AND edited<? AND sent IS NOT NULL',scope,before)
    },
    async flush(send:(gzip:Uint8Array)=>Promise<string[]>){
      if(sending) return
      sending=true
      try{
        const changes=db.getAllSync<Entry>('SELECT id,record,field,value,edited FROM drafts WHERE scope=? AND sent IS NULL ORDER BY edited,rowid LIMIT 50',scope)
        if(!changes.length) return
        const ack=new Set(await send(gzipSync(strToU8(JSON.stringify(changes)))))
        for(const change of changes) if(ack.has(change.id))
          db.runSync('UPDATE drafts SET sent=? WHERE scope=? AND id=?',Date.now(),scope,change.id)
      } finally {sending=false}
    }
  }
}
