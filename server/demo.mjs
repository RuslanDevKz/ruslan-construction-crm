import {register} from './inquiries.mjs'
import {phoneKey} from './phone.mjs'
import { roster } from './demo-clients.mjs'
import { createHash, randomBytes } from 'node:crypto'

// This handler receives only the demo collection. It never resolves real accounts.
const lifetime = 86400
const user = {id:'guest',name:'Демо-пользователь',role:'Владелец',demo:true}
function seed(){
  const date = offset=>new Date(Date.now()+18000000+offset*86400000).toISOString().slice(0,10)
  const employees=['Алия','Марат'].map((name,i)=>({id:'e'+i,name,email:'agent'+i+'@example.invalid',access:'Активен',role:'Менеджер'}))
  const projects=[{id:'p0',name:'ЖК «Горизонт»',address:'Астана, Есиль',progress:68},{id:'p1',name:'ЖК «Парк»',address:'Астана, Нура',progress:45}]
  const stages=['Новая заявка','Связались','Подбор','Бронь','Договор подписан','Отказ']
  const clients=roster.map(([name,manager],i)=>({
    id:'sample-'+i,name,manager,contact:date(-(i%14)),
    phone:'+7 000 731 00 '+String(i+1).padStart(2,'0'),email:'sample-'+(i+1)+'@example.invalid'
  }))
  const participants=clients.slice(12,12+stages.length)
  const deals=participants.map((c,i)=>({
    id:'d'+i,client:c.id,project:'p'+i%2,manager:c.manager,source:'Сайт',stage:stages[i],created:date(-i),
    rooms:2,budget:35000000,method:'Ипотека',history:[{at:date(-i),note:'Заявка с сайта'}],
    ...(i===3?{bookings:[date(0)]}:{}),
    ...(i===4?{contract:'DEMO-01',signed:date(0),price:32000000}:{}),
    ...(i===5?{reason:'Покупка отложена',refusedAt:date(0)}:{})
  }))
  const units=Array.from({length:12},(_,i)=>({
    id:'u'+i,project:'p'+i%2,number:String(101+i),floor:1,block:'А',area:60,rooms:2,price:32000000,
    status:'Свободна',...(i===3?{deal:'d3',status:'В брони',until:date(1)+'T17:00'}:{}),
    ...(i===4?{deal:'d4',status:'Продана'}:{})
  }))
  return {clients,deals,employees,projects,units,
    tasks:[{id:'t1',manager:'e0',deal:'d0',title:'Уточнить пожелания клиента',due:date(1)+'T11:00',status:'Открыта'}],
    visits:[{id:'v1',client:participants[2].id,project:'p0',date:date(1),time:'14:00',status:'Подтверждён'}],
    payments:[{id:'pay1',unit:'u4',date:date(0),paidAt:date(0),amount:12000000,status:'Оплачен'},
      {id:'pay2',unit:'u4',date:date(3),amount:20000000,status:'Ожидает оплаты'}]}
}

export async function demo(rows,req,res,body,local,valid){
  const cookie=req.headers.cookie?.match(/(?:^|; *)crm_demo=([a-f0-9]{64})(?:;|$)/)?.[1]
  const sid=cookie || randomBytes(32).toString('hex')
  const _id=createHash('sha256').update('roster-31:'+sid).digest('hex')
  const expires=new Date(Date.now()+lifetime*1000)
  const setCookie=age=>res.setHeader('Set-Cookie','crm_demo='+sid+'; Path=/api/demo; Max-Age='+age+'; HttpOnly; SameSite=Strict'+(local?'':'; Secure'))
  if(req.method==='GET'){
    const doc=cookie && await rows.findOne({_id,expires:{$gt:new Date()}})
    setCookie(lifetime)
    return [200,{user,version:doc?.version??0,data:doc?.data??seed()}]
  }
  if(!cookie)return [401,{}]
  if(req.method==='POST'&&body?.action==='createLead'){
    for(let attempt=0;attempt<4;attempt++){
      const doc=await rows.findOne({_id,expires:{$gt:new Date()}})
      const version=doc?.version??0
      const {data,created}=register(doc?.data??seed(),user,body)
      if(!created)return [200,{user,version,data}]
      if(Buffer.byteLength(JSON.stringify(data))>256000)return [413,{}]
      try{
        const saved=await rows.updateOne({_id,version},{$set:{data,expires},$inc:{version:1}},{upsert:!doc})
        if(saved.matchedCount||saved.upsertedCount){
          setCookie(lifetime)
          return [201,{user,version:version+1,data}]
        }
      }catch(error){if(error.code!==11000)throw error}
    }
    return [409,{}]
  }
  if(req.method==='POST'){
    setCookie(0)
    return [200,{}]
  }
  const {version,data}=body??{}
  if(!Number.isSafeInteger(version)||version<0||!valid(data)||body.reset)return [400,{}]
  if(Buffer.byteLength(JSON.stringify(data))>256000)return [413,{}]
  const phones=data.clients.map(c=>phoneKey(c.phone))
  if(new Set(phones).size!==phones.length)return [409,{}]
  if(version===0){
    await rows.insertOne({_id,version:1,data,expires})
  }else{
    const result=await rows.updateOne({_id,version,expires:{$gt:new Date()}},{$set:{data,expires},$inc:{version:1}})
    if(!result.matchedCount)return [409,{}]
  }
  setCookie(lifetime)
  return [200,{version:version+1}]
}
