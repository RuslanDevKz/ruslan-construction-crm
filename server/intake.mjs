import { createHash, randomUUID } from 'node:crypto'
import { Client } from './Client.mjs'

const sites = new Set(['https://ruslan-construction.vercel.app','https://ruslandevkz.github.io','https://helpful-sorbet-955eee.netlify.app'])
const projects = ['ЖК Astana City','Северный парк','Резиденция на холме','Квартал у реки']
const services = new Map([
  ['consult','Консультация по выбору квартиры'],['tour','Экскурсия по жилому комплексу'],
  ['mortgage','Подбор ипотечной программы'],['callback','Обратный звонок']
])
const periods = ['В ближайшее время','Сегодня, 09:00–13:00','Сегодня, 13:00–19:00','Завтра, 09:00–13:00','Завтра, 13:00–19:00']
const slots = ['10:00','11:30','13:00','14:30','16:00','17:30']
const allowed = new Set(['requestId','name','phone','service','project','date','time','preferred','comment','website'])
const hash = text=>createHash('sha256').update(text).digest('hex')

export function validateLead(body,now){
  if(!body || typeof body!=='object' || Array.isArray(body) ||
      Object.entries(body).some(([key,v])=>!allowed.has(key)||typeof v!=='string'||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)))return
  const {requestId,service,project,date,time,preferred,website}=body
  const name=body.name?.trim(),comment=body.comment?.trim()||''
  if(website || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(requestId) ||
     !name || name.length>90 || !/\p{L}/u.test(name) || /[<>\r\n]/.test(name) ||
     !/^\+?[0-9 ()-]{10,24}$/.test(body.phone) || comment.length>1000 ||
     !services.has(service) || !projects.includes(project))return
  let digits=body.phone.replace(/\D/g,'')
  if(digits.length===10) digits='7'+digits
  digits=digits.replace(/^8/,'7')
  if(!/^7[67]\d{9}$/.test(digits))return
  if(service==='callback'){
    if(!periods.includes(preferred)||date||time)return
  }else{
    if(preferred||!/^\d{4}-\d\d-\d\d$/.test(date)||!slots.includes(time))return
    const day=new Date(date+'T00:00Z')
    if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date||!day.getUTCDay()||
       date+'T'+time<=now || +day>Date.now()+366*86400000)return
  }
  return {requestId,name,comment,project,service,date,time,preferred,digits}
}

// Distributed limits shared by all serverless instances. Expired buckets have a TTL index.
async function limit(db,key,max,seconds){
  const window=Math.floor(Date.now()/(seconds*1000))
  const _id=hash(key+':'+window)
  const expires=new Date((window+1)*seconds*1000)
  const bucket=await db.collection('lead_limits').findOneAndUpdate({_id},
    {$inc:{count:1},$setOnInsert:{expires}},{upsert:true,returnDocument:'after'})
  return bucket.count<=max
}

export async function intake(client,req,res,send,local){
  const origin=req.headers.origin
  res.setHeader('Vary','Origin')
  if(!sites.has(origin) && !(local&&/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)))return send(403,{})
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers','Content-Type')
  if(req.method==='OPTIONS')return send(204)
  if(req.method!=='POST')return send(405,{})
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{})
  if(Number(req.headers['content-length'])>8192)return send(413,{})
  const db=client.db()
  const ip=process.env.VERCEL ? (req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0].trim() : req.socket.remoteAddress
  if(!await limit(db,'ip:'+ip,12,600))return send(429,{})
  let body=req.body
  if(body===undefined){
    let raw=''
    req.setEncoding('utf8')
    for await(const chunk of req){raw+=chunk;if(raw.length>8192)return send(413,{})}
    body=JSON.parse(raw)
  }
  const now=new Date(Date.now()+5*3600000).toISOString().slice(0,16)
  const lead=validateLead(body,now)
  if(!lead)return send(400,{})
  const {digits,name,project,service,comment,date,time,preferred,requestId}=lead
  if(!await limit(db,'phone:'+digits,4,3600)||!await limit(db,'global',100,600))return send(429,{})
  const day=now.slice(0,10)
  const work=db.collection('workspaces')
  // Serialize against CRM edits and reuse the unique normalized phone key.
  for(let attempt=0;attempt<2;attempt++){
    try{
      await client.withSession(session=>session.withTransaction(async()=>{
        const doc=await work.findOne({_id:'main',clientSchema:1},{session})
        const data=doc.data
        if(data.deals.some(d=>d.requestId===requestId))return
        const existing=await db.collection('clients').findOne({phoneKey:digits},{session})
        const managers=data.employees.filter(e=>e.access==='Активен'&&e.role==='Менеджер')
        const manager=managers.find(e=>e.id===existing?.manager)?.id || managers[data.deals.length%managers.length]?.id || ''
        const clientId=existing?.id||randomUUID()
        const projectId=data.projects.find(p=>p.name===project)?.id
        const history=[{at:now,note:services.get(service)+' · '+project+' · '+(preferred||date+' '+time)+' (Астана)'}]
        if(comment)history.push({at:now,note:comment,comment:true})
        const deal={id:randomUUID(),client:clientId,manager,project:projectId||randomUUID(),source:'Сайт',
          stage:'Новая заявка',budget:0,rooms:0,method:'',created:day,createdAt:new Date().toISOString(),history,
          requestId,service,...(preferred?{preferred}:{appointment:date+'T'+time})}
        const push={'data.deals':{$each:[deal],$position:0}}
        if(!projectId)push['data.projects']={id:deal.project,name:project,address:'Астана'}
        await work.updateOne({_id:'main'},{$push:push,$inc:{version:1}},{session})
        if(!existing){
          const phone='+7 '+digits.slice(1,4)+' '+digits.slice(4,7)+' '+digits.slice(7,9)+' '+digits.slice(9)
          await new Client(db,session).sync([],[{id:clientId,name,phone,email:'',manager,contact:day}],data.employees)
        }
      },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}}))
      return send(201,{accepted:true})
    }catch(error){
      if(error.code!==11000||attempt)throw error
    }
  }
}

