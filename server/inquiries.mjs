import {randomUUID} from 'node:crypto'
import {RequestError} from './Client.mjs'
import {formatPhone,phoneKey} from './phone.mjs'

export function incoming({name,phone,requestId,existing,manager,project,source,history,received=new Date()}){
  const createdAt=received.toISOString()
  const created=new Date(+received+5*3600000).toISOString().slice(0,10)
  const contactPhone=formatPhone(phone)
  const client=existing??{id:randomUUID(),name,phone:contactPhone,email:'',manager,contact:created}
  const deal={id:randomUUID(),client:client.id,project,manager,source,stage:'Новая заявка',
    created,createdAt,requestId,contactName:name,contactPhone,repeat:Boolean(existing),
    budget:0,rooms:0,method:'',history}
  return {client,deal}
}

// Resolve against the full workspace inside the transaction, before role projection.
export function register(data,user,input){
  if(!['Менеджер','Руководитель','Владелец'].includes(user.role))throw new RequestError(403,'Forbidden')
  const {requestId,name,phone,manager,project,source,note='',budget=0,rooms=0,method=''}=input
  if(typeof requestId!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i.test(requestId))
    throw new RequestError(400,'Invalid request id')
  const previous=data.deals.find(d=>d.registeredBy===user.id&&d.requestId===requestId)
  if(previous)return {data,created:false}
  if(user.role==='Менеджер'&&manager!==user.id)throw new RequestError(403,'Forbidden')
  if(typeof name!=='string'||!name.trim()||name.length>200||
    typeof phone!=='string'||!/^\+?[0-9 ()-]{10,32}$/.test(phone)||!/^7\d{10}$/.test(phoneKey(phone))||
    !data.projects.some(p=>p.id===project)||!data.employees.some(e=>e.id===manager&&e.access==='Активен'&&e.role==='Менеджер')||
    !['Телефон','Ватсап','Сайт','Офис'].includes(source)||typeof note!=='string'||note.length>10000||
    !Number.isFinite(budget)||budget<0||!Number.isInteger(rooms)||rooms<0||rooms>20||
    !['','Ипотека','Полная оплата','Рассрочка'].includes(method))throw new RequestError(400,'Invalid inquiry')
  const key=phoneKey(phone)
  const existing=data.clients.find(c=>phoneKey(c.phone)===key)
  const received=new Date()
  const at=new Date(+received+5*3600000).toISOString().slice(0,16)
  const history=[{at,note:existing?'Заявка создана для существующего клиента':'Заявка создана'}]
  if(note.trim())history.push({at,note:note.trim(),comment:true})
  const {client,deal}=incoming({name:name.trim(),phone,requestId,existing,manager,project,source,history,received})
  Object.assign(deal,{budget,rooms,method,registeredBy:user.id})
  let clients=data.clients
  if(!existing)clients=[client,...clients]
  else if(note.trim()&&(user.role!=='Менеджер'||existing.manager===user.id)){
    clients=clients.map(c=>c.id===existing.id?{...c,contact:deal.created}:c)
  }
  return {data:{...data,clients,deals:[deal,...data.deals]},created:true}
}
