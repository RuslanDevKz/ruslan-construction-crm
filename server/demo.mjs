import {register} from './inquiries.mjs'
import {phoneKey} from './phone.mjs'
import {createHash,randomBytes,randomUUID} from 'node:crypto'

const lifetime=86400
const user={id:'guest',name:'Демо-пользователь',role:'Владелец',demo:true}

// This handler has no access to source collections or publisher operations.
// The snapshot is read-only. Only the first edit creates a private copy.
export async function demo(store,req,res,body,local,valid){
  const cookie=req.headers.cookie?.match(/(?:^|; *)crm_preview=([a-f0-9]{64})(?:;|$)/)?.[1]
  const sid=cookie||randomBytes(32).toString('hex')
  const _id=createHash('sha256').update('preview-v1:'+sid).digest('hex')
  const setCookie=age=>res.setHeader('Set-Cookie','crm_preview='+sid+'; Path=/api/demo; Max-Age='+age+'; HttpOnly; SameSite=Strict'+(local?'':'; Secure'))
  if(req.method!=='GET'&&!cookie)return [401,{}]
  if(req.method==='POST'&&body?.action==='logout'){
    setCookie(0)
    return [200,{}]
  }
  const saved=cookie&&await store.session(_id)
  const current=saved||await store.snapshot()
  if(!current)return [503,{error:'Demo not ready'}]
  const reply=(doc,status=200)=>[status,{user,version:doc.version,data:doc.data}]
  if(req.method==='GET'){
    setCookie(lifetime)
    return reply(current)
  }
  let data
  if(req.method==='POST'&&body?.action==='createLead'){
    if(body.version!==current.version&&!current.data.deals.some(d=>d.registeredBy===user.id&&d.requestId===body.requestId))return [409,{}]
    const result=register(current.data,user,body)
    if(!result.created)return reply(current)
    data=result.data
  }else if(req.method==='PUT'){
    data=body?.data
    if(!valid(data)||body.reset)return [400,{}]
    if(new Set(data.clients.map(c=>phoneKey(c.phone))).size!==data.clients.length)return [409,{}]
  }else return [400,{}]
  if(body.version!==current.version)return [409,{}]
  if(Buffer.byteLength(JSON.stringify(data))>3000000)return [413,{}]
  const next={version:randomUUID(),data,expires:new Date(Date.now()+lifetime*1000)}
  if(!await store.save(_id,saved?.version,next))return [409,{}]
  setCookie(lifetime)
  return req.method==='POST'?reply(next,201):[200,{version:next.version}]
}

// Only these fixed operations are available to the demo, regardless of payload.
export function demoStore(snapshots,sessions){
  return {
    snapshot:()=>snapshots.findOne({_id:'published'},{projection:{data:1,version:1,_id:0}}),
    session:_id=>sessions.findOne({_id,expires:{$gt:new Date()}}),
    async save(_id,version,next){
      try{
        const filter=version?{_id,version,expires:{$gt:new Date()}}:{_id,expires:{$lte:new Date()}}
        const result=await sessions.updateOne(filter,{$set:next},{upsert:!version})
        return Boolean(result.matchedCount||result.upsertedCount)
      }catch(error){
        if(error.code===11000)return false
        throw error
      }
    }
  }
}
