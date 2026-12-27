import {randomUUID} from 'node:crypto'
import {formatPhone,phoneKey} from './phone.mjs'

// Positive lists only. Never copy a source object (including nested history).
const groups=['employees','projects','clients','deals','units','tasks','payments','visits']
const pick=(v,allowed)=>allowed.includes(v)?v:''
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))?v:''
const deadline=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v)&&Number.isFinite(Date.parse(v+'+05:00'))?v:''
const label=i=>String(i+1).padStart(2,'0')
const price=i=>24500000+(i%17)*875000

export function projectDemo(data){
  const ids={}
  for(const group of groups){
    const rows=data[group]
    ids[group]=new Map(rows.map(row=>[row.id,randomUUID()]))
    if(rows.some(row=>typeof row.id!=='string'||!row.id)||ids[group].size!==rows.length)
      throw new Error('Invalid source identities')
  }
  function ref(group,id){
    if(!id)return ''
    const mapped=ids[group].get(id)
    if(!mapped)throw new Error('Broken reference in '+group)
    return mapped
  }
  const reasons=new Map()
  const projects=data.projects.map((r,i)=>({
    id:ref('projects',r.id),name:'ЖК «Проект '+label(i)+'»',address:'Астана · Район '+label(i),
    progress:Number.isInteger(r.progress)&&r.progress>=0&&r.progress<=100?r.progress:0
  }))
  const employees=data.employees.map((r,i)=>({
    id:ref('employees',r.id),name:'Сотрудник '+label(i),email:'agent'+i+'@example.invalid',
    role:pick(r.role,['Менеджер','Руководитель','Администратор']),
    access:pick(r.access,['Активен','Отключён'])
  }))
  const excluded=new Set([...data.clients.map(c=>phoneKey(c.phone)),...data.deals.map(d=>phoneKey(d.contactPhone))])
  let number=9000000
  function unusedPhone(){
    while(excluded.has('7000'+number))number++
    return formatPhone('7000'+number++)
  }
  const clients=data.clients.map((r,i)=>({
    id:ref('clients',r.id),name:'Учебный клиент '+label(i),email:'client'+i+'@example.invalid',
    phone:unusedPhone(),contact:date(r.contact),manager:ref('employees',r.manager)
  }))
  const units=data.units.map((r,i)=>({
    id:ref('units',r.id),project:ref('projects',r.project),number:String(501+i),block:'А',
    floor:1+i%12,rooms:1+i%4,area:39+(i%4)*16,price:price(i),
    status:pick(r.status,['Свободна','В брони','Продана']),
    ...(r.deal?{deal:ref('deals',r.deal)}:{}),...(deadline(r.until)?{until:r.until}:{})
  }))
  const deals=data.deals.map((r,i)=>{
    const id=ref('deals',r.id)
    const unit=units.find(u=>u.deal===id)
    if(r.reason&&!reasons.has(r.reason))reasons.set(r.reason,'Причина '+label(reasons.size))
    return {
      id,client:ref('clients',r.client),project:ref('projects',r.project),manager:ref('employees',r.manager),
      source:pick(r.source,['Телефон','Ватсап','Сайт','Офис']),
      stage:pick(r.stage,['Новая заявка','Связались','Подбор','Бронь','Договор подписан','Отказ']),
      created:date(r.created),archived:r.archived===true,repeat:r.repeat===true,
      method:pick(r.method,['Ипотека','Полная оплата','Рассрочка']),
      budget:r.budget?price(i):0,rooms:r.rooms?1+i%4:0,
      bookings:(r.bookings??[]).map(date).filter(Boolean),
      ...(r.contract?{contract:'DEMO-'+label(i),price:unit?.price??price(i)}:{}),
      ...(r.signed?{signed:date(r.signed)}:{}),...(r.refusedAt?{refusedAt:date(r.refusedAt)}:{}),
      ...(r.reason?{reason:reasons.get(r.reason)}:{}),
      history:r.history.map(h=>({
        at:date(h.at)||date(String(h.at).slice(0,10)),
        note:h.comment===true?'Учебный комментарий':'Событие в истории сделки',
        comment:h.comment===true
      }))
    }
  })
  const tasks=data.tasks.map((r,i)=>({
    id:ref('tasks',r.id),deal:ref('deals',r.deal),manager:ref('employees',r.manager),
    title:'Задача по сделке № '+label(i),due:deadline(r.due),
    status:pick(r.status,['Открыта','Выполнена','Отменена'])
  }))
  const visits=data.visits.map((r,i)=>({
    id:ref('visits',r.id),client:ref('clients',r.client),project:ref('projects',r.project),
    date:date(r.date),time:(10+i%8)+':00',status:pick(r.status,['Подтверждён','Ожидает подтверждения','Отменён'])
  }))
  // Synthetic amounts even for months with only one payment.
  const payments=data.payments.map((r,i)=>({
    id:ref('payments',r.id),unit:ref('units',r.unit),date:date(r.date),
    amount:1500000+(i%13)*375000,status:pick(r.status,['Ожидает оплаты','Оплачен']),
    reminded:r.reminded===true,...(r.paidAt?{paidAt:date(r.paidAt)}:{})
  }))
  return {employees,projects,clients,deals,units,tasks,payments,visits}
}
