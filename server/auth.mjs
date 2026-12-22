import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify, isDeepStrictEqual } from 'node:util'
import { RequestError } from './Client.mjs'

const derive = promisify(scrypt)
const digest = value => createHash('sha256').update(value).digest('hex')
const token = req => digest(req.headers.cookie?.match(/(?:^|; *)crm_sid=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
const denied = () => { throw new RequestError(403,'Forbidden') }
const attempts = new Map()

export async function credentials(password) {
  if (typeof password!=='string' || password.length<12 || password.length>256)
    throw new RequestError(400,'Invalid password length')
  const salt = randomBytes(16).toString('hex')
  return {salt,hash:(await derive(password,salt,64)).toString('hex')}
}

export async function login(db,req,res,body,local) {
  const accounts = db.collection('accounts')
  const cookie = (value,age) => res.setHeader('Set-Cookie',
    'crm_sid='+value+'; HttpOnly; SameSite=Strict; Path=/api; Max-Age='+age+(local?'':'; Secure'))
  if (body?.action==='logout') {
    await accounts.updateOne({token:token(req)},{$unset:{token:'',expires:''}})
    cookie('',0)
    return [200,{}]
  }
  const email = String(body?.email||'').trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email) || typeof body.password!=='string' || body.password.length>256)
    throw new RequestError(400,'Invalid input')
  const now = Date.now()
  for (const [key,value] of attempts) if (value.until<now) attempts.delete(key)
  const rate = attempts.get(email) || {count:0,until:now+60000}
  attempts.set(email,rate)
  if (++rate.count>10) throw new RequestError(429,'Retry later')
  const doc = await db.collection('workspaces').findOne({_id:'main'})
  const member = doc.data.employees.find(e=>e.email.toLowerCase()===email)
  if (body.action==='setup') {
    if (!local || member || await accounts.findOne({_id:'owner'})) denied()
    await accounts.insertOne({_id:'owner',email,...await credentials(body.password)})
  }
  const owner = await accounts.findOne({_id:'owner'})
  const teacher = await accounts.findOne({_id:'teacher',email,sandbox:true,validUntil:{$gt:new Date()}})
  const account = owner?.email===email ? owner : teacher || member?.access==='Активен' &&
    await accounts.findOne({_id:member.id})
  const actual = await derive(body.password,account?.salt || 'invalid',64)
  if (!account || !timingSafeEqual(actual,Buffer.from(account.hash,'hex'))) throw new RequestError(401,'Invalid login')
  const value = randomBytes(32).toString('hex')
  const result = await accounts.updateOne({_id:account._id,hash:account.hash},
    {$set:{token:digest(value),expires:new Date(Date.now()+43200000)}})
  if (!result.matchedCount) denied()
  attempts.delete(email)
  cookie(value,43200)
  return [200,{}]
}

export async function identity(db,session,req,doc) {
  const account = await db.collection('accounts').findOne({token:token(req),expires:{$gt:new Date()}},{session})
  if (account?._id==='owner') return {id:'owner',name:'Владелец',role:'Владелец',email:account.email}
  if (account?.sandbox===true && account._id==='teacher') {
    if (account.validUntil<=new Date()) return
    return {id:'teacher',name:'Преподаватель',role:'Руководитель',sandbox:true}
  }
  return doc.data.employees.find(e=>e.id===account?._id && e.access==='Активен')
}

export async function changeUsers(db,session,user,data,reset) {
  const owner = await db.collection('accounts').findOne({_id:'owner'},{session})
  const emails = new Set([owner.email])
  for (const e of data.employees) {
    if (!e.name?.trim() || ['owner','teacher'].includes(e.id) || typeof e.email!=='string' || emails.has(e.email.toLowerCase()) ||
        !['Менеджер','Руководитель','Администратор'].includes(e.role) || !['Активен','Отключён'].includes(e.access) ||
        Object.keys(e).some(k=>!['id','name','email','access','role'].includes(k)))
      throw new RequestError(400,'Invalid employee')
    emails.add(e.email.toLowerCase())
  }
  if (!reset) return
  if (!['Владелец','Администратор'].includes(user.role) || !data.employees.some(e=>e.id===reset.id)) denied()
  await db.collection('accounts').replaceOne({_id:reset.id},await credentials(reset.password),{upsert:true,session})
}

export function visible(user,data) {
  if (user.role==='Владелец') return data
  if (user.role==='Администратор') return {...data,clients:[],deals:[],tasks:[],units:[],visits:[],payments:[]}
  const limited = {...data,visits:[],payments:[]}
  if (user.role==='Руководитель') return limited
  const own = row=>row.manager===user.id
  const deals = data.deals.filter(own)
  return {...limited,employees:[user],deals,tasks:data.tasks.filter(own),
    clients:data.clients.filter(c=>own(c)||deals.some(d=>!d.archived&&d.client===c.id))}
}

export function merge(user,full,input) {
  if (user.role==='Владелец') return input
  const old = visible(user,full)
  const permitted = user.role==='Администратор'?['employees','projects']:['clients','tasks','deals','units']
  const result = {...full}
  for (const key of Object.keys(full)) {
    if (isDeepStrictEqual(old[key],input[key])) continue
    if(key==='payments' && user.role!=='Администратор'){
      const added=[]
      for(const payment of input.payments){
        if(full.payments.some(p=>isDeepStrictEqual(p,payment)))continue
        const unit=input.units.find(u=>u.id===payment.unit && u.status==='Продана')
        const deal=input.deals.find(d=>d.id===unit?.deal && d.contract)
        if(!deal || !old.deals.some(d=>d.id===deal.id&&!d.contract) ||
          payment.amount!==deal.price || payment.status!=='Ожидает оплаты' ||
          [...full.payments,...added].some(p=>p.id===payment.id||p.unit===payment.unit))denied()
        added.push(payment)
      }
      result.payments=[...added,...full.payments]
      continue
    }
    if (!permitted.includes(key)) denied()
    const hidden = full[key].filter(row=>!old[key].some(v=>v.id===row.id))
    if (old[key].some(row=>!input[key].some(v=>v.id===row.id))) denied()
    for (const row of input[key]) {
      if (hidden.some(h=>h.id===row.id)) denied()
      if (user.role!=='Менеджер' || old[key].some(v=>isDeepStrictEqual(v,row))) continue
      if (key==='units') {
        const previous = old.units.find(v=>v.id===row.id)
        if (previous?.deal && !old.deals.some(d=>d.id===previous.deal)) denied()
        if (row.deal && !input.deals.some(d=>d.id===row.deal)) denied()
      } else if (row.manager!==user.id) denied()
      if (key==='deals' && !input.clients.some(c=>c.id===row.client)) denied()
      if (key==='tasks' && !input.deals.some(d=>d.id===row.deal)) denied()
    }
    result[key]=[...input[key],...hidden]
  }
  return result
}
