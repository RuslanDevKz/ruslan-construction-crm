import { astanaTime, expireBookings, formatPhone, paymentDetails, paymentStatuses, phoneKey, roles, ruDate, sources, stages, today, uid, visitStatuses, type Client, type Data, type Deal, type Employee, type Payment, type Project, type Stage, type Task, type Unit, type Visit } from './data'
import { numeric, optionsOf, value, type Editor } from './ui'

export type Workspace = {
  demoMode?:boolean
  data: Data
  update: (change: (data: Data)=>Data, message?: string,reset?:{id:string;password:string})=>void
  edit: (editor: Editor)=>void
  manager?: string
  removeClient?:(id:string)=>void
  phoneTaken: (phone:string)=>boolean
  dealForTask: (task:Task)=>{deal:Deal;clientName:string}|undefined
}
export function replace<T extends {id:string}>(rows:T[], row:T) {
  return rows.some(item=>item.id===row.id)?rows.map(item=>item.id===row.id?row:item):[row,...rows]
}
export const named = (rows:{id:string;name:string}[],id?:string) => rows.find(row=>row.id===id)?.name ?? '—'
const record = (deal:Deal,note:string) => [...deal.history,{at:astanaTime(),note}]
const staff = (data:Data,id?:string) => optionsOf(data.employees.filter(employee=>employee.access==='Активен'||employee.id===id))
const ordinaryStages = stages.slice(0,3)
export const taskStatuses = ['Открыта','Выполнена','Отменена']

// Older records stored comments immediately after the corresponding form event.
export function latestComment(deal:Deal){
  for(let i=deal.history.length-1;i>=0;i--){
    const entry=deal.history[i]
    if(entry.comment)return entry.note
    const previous=deal.history[i-1]
    if(previous && !previous.comment && /^(Заявка создана( для существующего клиента)?$|Данные сделки обновлены$|Этап изменён: )/.test(previous.note)
      && !/^(Данные сделки обновлены$|Этап изменён: |Бронь квартиры № |Бронь снята$|Отказ: |Подписан договор |Срок брони истёк$)/.test(entry.note))return entry.note
  }
}

function DealHistory({deal}:{deal:Deal}){
  return <ul className="interaction-log">{[...deal.history].reverse().map((item,index)=>
    <li key={index}><time>{ruDate(item.at)}</time> · <span>{item.note}</span></li>
  )}</ul>
}

export function dealEditor(workspace:Workspace, deal?:Deal, existing?:Client) {
  const {data,edit,update} = workspace
  const client = existing ?? data.clients.find(row=>row.id===deal?.client)
  const unit = deal&&data.units.find(row=>row.deal===deal.id)
  const locked = deal && !ordinaryStages.includes(deal.stage)
  edit({
    title:deal?'Карточка сделки':'Новая заявка',
    info:deal&&<><p className="record-note">{deal.stage}{unit&&' · Квартира № '+unit.number}{unit?.until&&' · Бронь до '+ruDate(unit.until)}{deal.contract&&' · Договор '+deal.contract+' от '+ruDate(deal.signed)}{deal.reason&&' · '+deal.reason}</p>
      <details className="record-history" open><summary>История сделки ({deal.history.length})</summary><DealHistory deal={deal}/></details></>,
    actions:deal&&<><button className="button secondary" onClick={()=>taskEditor(workspace,undefined,deal)}>Добавить задачу</button>
      {!deal.contract&&deal.stage!=='Отказ'&&(!workspace.manager||!unit)&&<button className="button secondary" onClick={()=>bookingEditor(workspace,deal)}>{unit?'Управлять бронью':'Забронировать'}</button>}
      {unit?.status==='В брони'&&<button className="button secondary" onClick={()=>contractEditor(workspace,deal)}>Договор</button>}
      {!deal.contract&&deal.stage!=='Отказ'&&<button className="button secondary" onClick={()=>refuseEditor(workspace,deal)}>Оформить отказ</button>}
      {!workspace.manager&&!unit&&!deal.contract&&<button className="button danger" onClick={()=>edit({title:'Архивировать сделку?',info:<p>Сделка исчезнет из списка и отчёта. Карточка клиента сохранится.</p>,submit:'Архивировать',save:()=>{
        update(current=>({...current,deals:replace(current.deals,{...deal,archived:true}),tasks:current.tasks.map(task=>task.deal===deal.id&&task.status==='Открыта'?{...task,status:'Отменена'}:task)}),'Сделка архивирована')
      }})}>Архивировать</button>}</>,
    fields:[
      {name:'name',label:'Имя клиента',value:client?.name,readOnly:Boolean(client)},
      {name:'phone',label:'Телефон',type:'tel',value:client?.phone,readOnly:Boolean(client),placeholder:'+7 700 000 00 00'},
      {name:'source',label:'Источник',options:sources,value:deal?.source},
      {name:'project',label:'Жилой комплекс',options:optionsOf(data.projects),value:deal?.project ?? unit?.project},
      {name:'manager',label:'Ответственный',options:staff(data,deal?.manager),value:deal?.manager ?? client?.manager ?? data.employees.find(person=>person.access==='Активен')?.id},
      ...(locked?[]:[{name:'stage',label:'Этап',options:[...ordinaryStages],value:deal?.stage ?? stages[0]}]),
      {name:'budget',label:'Бюджет, ₸',type:'number',value:deal?.budget,min:0,optional:true},
      {name:'rooms',label:'Комнатность',type:'number',value:deal?.rooms||undefined,min:1,max:20,optional:true},
      {name:'method',label:'Способ оплаты',options:['Ипотека','Полная оплата','Рассрочка'],value:deal?.method,optional:true},
      {name:'note',label:'Запись в историю',type:'textarea',optional:true},
    ],
    save:form=>{
      const phone = value(form,'phone')
      const name = value(form,'name')
      const project = value(form,'project')
      if(!name||!/^7\d{10}$/.test(phoneKey(phone)))return 'Введите имя и казахстанский номер телефона в формате +7 700 000 00 00.'
      if(unit&&project!==unit.project)return 'Сначала освободите квартиру, чтобы изменить ЖК.'
      const duplicate = data.clients.find(row=>phoneKey(row.phone)===phoneKey(phone))
      if(!client&&!duplicate&&workspace.phoneTaken(phone))return 'Телефон уже есть в CRM. Обратитесь к руководителю.'
      const person = client ?? duplicate ?? {id:uid(),name,phone:formatPhone(phone),email:'',manager:value(form,'manager'),contact:today()}
      const stage = locked?deal.stage:value(form,'stage') as Stage
      const note = value(form,'note')
      const history:Deal['history'] = deal ? record(deal,deal.stage!==stage?'Этап изменён: '+stage:'Данные сделки обновлены') : [{at:astanaTime(),note:duplicate?'Заявка создана для существующего клиента':'Заявка создана'}]
      if(note)history.push({at:astanaTime(),note,comment:true})
      const row:Deal = {...deal,id:deal?.id??uid(),client:person.id,project,stage,manager:value(form,'manager'),source:value(form,'source'),budget:numeric(form,'budget'),rooms:numeric(form,'rooms'),method:value(form,'method'),created:deal?.created??today(),history}
      update(current=>{
        const latest=deal&&current.deals.find(item=>item.id===deal.id)
        const updated=latest?{
          ...row,
          stage:locked?latest.stage:row.stage,
          history:[...latest.history,...history.slice(deal.history.length)],
        }:row
        return {
          ...current,
          deals:replace(current.deals,updated),
          clients:replace(current.clients,note?{...person,contact:today()}:person),
        }
      },duplicate&&!client?'Заявка привязана к существующему клиенту':'Сделка сохранена')
    },
  })
}

export function clientEditor(workspace:Workspace, client?:Client) {
  const {data,edit,update}=workspace
  const deals = data.deals.filter(deal=>deal.client===client?.id&&!deal.archived)
  edit({title:client?'Карточка клиента':'Новый клиент',
    info:client&&<details className="record-history" open={deals.length>0}>
      <summary>Сделки клиента ({deals.length})</summary>
      {deals.map(deal=><div key={deal.id} className="client-interaction">
        <button className="text-button" onClick={()=>dealEditor(workspace,deal)}>{named(data.projects,deal.project)} · {deal.stage} · {ruDate(deal.created)}</button>
        <DealHistory deal={deal}/>
      </div>)}
    </details>,
    actions:client&&<><button className="button secondary" onClick={()=>dealEditor(workspace,undefined,client)}>Создать сделку</button>
      {workspace.removeClient&&<button className="button danger" onClick={()=>edit({title:'Удалить клиента?',info:<p>{client.name}</p>,submit:'Удалить',save:()=>workspace.removeClient?.(client.id)})}>Удалить</button>}</>,
    fields:[
      {name:'name',label:'Имя клиента',value:client?.name},
      {name:'phone',label:'Телефон',type:'tel',value:client?.phone},
      {name:'email',label:'Почта',type:'email',optional:true,value:client?.email},
      {name:'manager',label:'Ответственный',options:staff(data,client?.manager),value:client?.manager},
      {name:'contact',label:'Последний контакт',type:'date',value:client?.contact??today()},
    ],
    save:form=>{
      const name=value(form,'name'),phone=value(form,'phone')
      if(!name||!/^7\d{10}$/.test(phoneKey(phone)))return 'Введите имя и казахстанский номер телефона в формате +7 700 000 00 00.'
      if(phoneKey(phone)!==phoneKey(client?.phone??'')&&workspace.phoneTaken(phone))return 'Этот телефон уже привязан к клиенту.'
      const row:Client={id:client?.id??uid(),name,phone:formatPhone(phone),email:value(form,'email'),manager:value(form,'manager'),contact:value(form,'contact')}
      update(current=>({...current,clients:replace(current.clients,row)}),'Клиент сохранён')
    },
  })
}

export function bookingEditor(workspace:Workspace, deal:Deal, releaseOnly=false) {
  const {data,edit,update}=workspace
  const currentUnit=data.units.find(unit=>unit.deal===deal.id&&unit.status==='В брони')
  function release(){
    if(!currentUnit||workspace.manager)return
    edit({title:'Снять бронь?',info:<p>Квартира № {currentUnit.number} станет доступна, сделка вернётся к подбору.</p>,submit:'Снять бронь',save:()=>{
      if(!currentUnit.until||currentUnit.until<=astanaTime())return 'Срок брони уже истёк.'
      update(current=>{
        const latest=current.deals.find(row=>row.id===deal.id)
        const reserved=current.units.find(row=>row.id===currentUnit.id&&row.deal===deal.id&&row.status==='В брони')
        if(!latest||!reserved)return current
        return {
          ...current,
          units:replace(current.units,{...reserved,status:'Свободна',deal:undefined,until:undefined}),
          deals:replace(current.deals,{...latest,stage:'Подбор',history:record(latest,'Бронь снята')}),
        }
      },'Бронь снята')
    }})
  }
  if(releaseOnly)return release()
  const available = data.units.filter(unit=>unit.project===deal.project&&(unit.status==='Свободна'||unit.id===currentUnit?.id))
  edit({title:currentUnit?'Управление бронью':'Бронирование квартиры',submit:currentUnit?'Обновить бронь':'Забронировать',
    info:<p className="record-note">{named(data.clients,deal.client)} · {named(data.projects,deal.project)} · время Астаны</p>,
    actions:currentUnit&&<button className="button danger" onClick={release}>Снять бронь</button>,
    fields:[
      {name:'unit',label:'Квартира',options:available.map(unit=>({value:unit.id,label:'№ '+unit.number+' · корпус '+unit.block+' · '+unit.rooms+' комн.'})),value:currentUnit?.id,placeholder:available.length?'Выберите':'Свободных квартир нет'},
      {name:'until',label:'Бронь до',type:'datetime-local',value:currentUnit?.until,min:astanaTime()},
    ],
    save:form=>{
      const id=value(form,'unit'),until=value(form,'until')
      const getUnit=(current:Data)=>expireBookings(current,undefined,!!workspace.manager).units.find(unit=>unit.id===id&&unit.project===deal.project&&(unit.status==='Свободна'||unit.deal===deal.id))
      if(!getUnit(data)||until<=astanaTime())return 'Выберите доступную квартиру и будущий срок.'
      update(current=>{
        current=expireBookings(current,undefined,!!workspace.manager)
        const chosen=getUnit(current)
        const existing=current.deals.find(row=>row.id===deal.id&&!row.archived&&!row.contract&&row.stage!=='Отказ')
        if(!chosen||!existing)return current
        const units=current.units.map(unit=>unit.id===id?{...unit,status:'В брони',deal:deal.id,until}:unit.deal===deal.id?{...unit,status:'Свободна',deal:undefined,until:undefined}:unit)
        return {...current,units,deals:replace(current.deals,{...existing,stage:'Бронь',bookings:current.units.some(unit=>unit.status==='В брони'&&unit.deal===deal.id)?existing.bookings:[...(existing.bookings??[]),today()],history:record(existing,'Бронь квартиры № '+chosen.number+' до '+ruDate(until))})}
      },'Бронь сохранена')
    },
  })
}

export function contractEditor(workspace:Workspace, deal:Deal) {
  const unit=workspace.data.units.find(row=>row.deal===deal.id&&row.status==='В брони')
  if(!unit)return
  workspace.edit({title:'Подписанный договор',submit:'Сохранить договор',
    fields:[{name:'contract',label:'Номер договора'},{name:'signed',label:'Дата подписания',type:'date',value:today(),max:today()},{name:'price',label:'Согласованная цена, ₸',type:'number',min:1,value:unit.price}],
    save:form=>{
      const contract=value(form,'contract'),signed=value(form,'signed')
      if(!contract)return 'Введите номер договора.'
      if(!unit.until||unit.until<=astanaTime())return 'Срок брони истёк. Оформите новую бронь.'
      const price=numeric(form,'price')
      const payment:Payment={id:uid(),unit:unit.id,amount:price,date:signed,status:paymentStatuses[0]}
      workspace.update(current=>({
        ...current,
        units:replace(current.units,{...unit,status:'Продана',until:undefined}),
        deals:replace(current.deals,{...deal,contract,signed,price,stage:'Договор подписан',history:record(deal,'Подписан договор '+contract)}),
        payments:replace(current.payments,payment),
      }),'Договор сохранён')
    },
  })
}

export function refuseEditor(workspace:Workspace, deal:Deal) {
  workspace.edit({title:'Отказ покупателя',submit:'Сохранить отказ',fields:[{name:'reason',label:'Причина отказа',type:'textarea'}],save:form=>{
    const reason=value(form,'reason')
    if(!reason)return 'Укажите причину отказа.'
    workspace.update(current=>{
      const latest=current.deals.find(row=>row.id===deal.id)
      if(!latest||latest.contract||latest.archived)return current
      return {
        ...current,
        units:current.units.map(unit=>unit.deal===deal.id&&unit.status==='В брони'?{...unit,status:'Свободна',deal:undefined,until:undefined}:unit),
        deals:replace(current.deals,{...latest,stage:'Отказ',reason,refusedAt:today(),history:record(latest,'Отказ: '+reason)}),
      }
    },'Отказ сохранён')
  }})
}

export function unitEditor(workspace:Workspace, unit?:Unit) {
  const {data,edit,update}=workspace
  const deal=data.deals.find(row=>row.id===unit?.deal)
  edit({title:unit?'Квартира № '+unit.number:'Новая квартира',
    info:unit&&<p className="record-note">{unit.status}{unit.until&&' · До '+ruDate(unit.until)}</p>,
    actions:unit?.status==='В брони'&&deal&&<button className="button secondary" onClick={()=>bookingEditor(workspace,deal)}>Управлять бронью</button>,
    fields:[
      {name:'project',label:'Жилой комплекс',options:optionsOf(data.projects),value:unit?.project},
      {name:'block',label:'Корпус',value:unit?.block},{name:'number',label:'Номер',value:unit?.number},
      {name:'floor',label:'Этаж',type:'number',min:0,value:unit?.floor},{name:'rooms',label:'Комнаты',type:'number',min:1,value:unit?.rooms},
      {name:'area',label:'Площадь, м²',type:'number',min:1,step:'0.01',value:unit?.area},{name:'price',label:'Цена, ₸',type:'number',min:1,value:unit?.price},
    ],
    save:form=>{
      const project=value(form,'project'),block=value(form,'block'),number=value(form,'number')
      if(!number||!block)return 'Укажите корпус и номер.'
      if(unit?.status&&unit.status!=='Свободна'&&project!==unit.project)return 'ЖК занятой квартиры нельзя изменить.'
      if(data.units.some(row=>row.id!==unit?.id&&row.project===project&&row.block===block&&row.number===number))return 'Квартира с этим номером уже есть в корпусе.'
      const row:Unit={...unit,id:unit?.id??uid(),project,block,number,floor:numeric(form,'floor'),rooms:numeric(form,'rooms'),area:numeric(form,'area'),price:numeric(form,'price'),status:unit?.status??'Свободна'}
      update(current=>{
        const latest=current.units.find(item=>item.id===row.id)
        return {...current,units:replace(current.units,latest?{...row,status:latest.status,deal:latest.deal,until:latest.until}:row)}
      },'Квартира сохранена')
    },
  })
}

export function taskEditor(workspace:Workspace, task?:Task, deal?:Deal) {
  const {data,edit,update}=workspace
  const linked=task&&workspace.dealForTask(task)
  const deals=data.deals.filter(row=>!row.archived||row.id===task?.deal)
  const dealOptions=deals.map(row=>({value:row.id,label:named(data.clients,row.client)+' · '+named(data.projects,row.project)}))
  if(linked&&!deals.some(row=>row.id===linked.deal.id)){
    dealOptions.push({value:linked.deal.id,label:linked.clientName+' · '+named(data.projects,linked.deal.project)})
  }
  edit({title:task?'Карточка задачи':'Новая задача',
    fields:[
      {name:'title',label:'Действие',value:task?.title},
      {name:'deal',label:'Сделка',options:dealOptions,value:task?.deal??deal?.id},
      {name:'manager',label:'Исполнитель',options:staff(data,task?.manager),value:task?.manager??deal?.manager,optional:true,placeholder:'Ответственный по сделке'},
      {name:'due',label:'Срок по Астане',type:'datetime-local',value:task?.due},
      {name:'status',label:'Статус',options:taskStatuses,value:task?.status??'Открыта'},
    ],
    save:form=>{
      const title=value(form,'title'),dealId=value(form,'deal')
      if(!title)return 'Укажите действие.'
      const selectedDeal=deals.find(row=>row.id===dealId)??(linked?.deal.id===dealId?linked.deal:undefined)
      if(!selectedDeal)return 'Выберите сделку.'
      const status=value(form,'status')
      if(selectedDeal.archived&&status==='Открыта')return 'К архивной сделке нельзя привязать открытую задачу.'
      const row:Task={id:task?.id??uid(),title,deal:dealId,manager:workspace.manager||value(form,'manager')||selectedDeal.manager,due:value(form,'due'),status}
      update(current=>({...current,tasks:replace(current.tasks,row)}),'Задача сохранена')
    },
  })
}

export function employeeEditor(workspace:Workspace, employee?:Employee) {
  const {data,edit,update}=workspace
  edit({title:employee?'Сотрудник':'Новый сотрудник',fields:[
    {name:'name',label:'Имя',value:employee?.name},{name:'email',label:'Почта',type:'email',value:employee?.email},
    ...(workspace.demoMode?[]:[{name:'password',label:employee?'Новый пароль (оставьте пустым без смены)':'Пароль',type:'password',optional:!!employee,placeholder:'Минимум 12 символов'}]),
    {name:'role',label:'Роль',options:roles,value:employee?.role},{name:'access',label:'Доступ',options:['Активен','Отключён'],value:employee?.access??'Активен'},
  ],save:form=>{
    const name=value(form,'name'),email=value(form,'email').toLowerCase()
    if(!name)return 'Укажите имя.'
    if(data.employees.some(row=>row.id!==employee?.id&&row.email===email))return 'Эта почта уже используется.'
    const password=String(form.get('password')??'')
    if(password && (password.length<12 || password.length>256))return 'Введите от 12 до 256 символов.'
    const row:Employee={id:employee?.id??uid(),name,email,role:value(form,'role'),access:value(form,'access')}
    update(current=>({...current,employees:replace(current.employees,row)}),'Сотрудник сохранён',password?{id:row.id,password}:undefined)
  }})
}

export function projectEditor(workspace:Workspace, project?:Project) {
  workspace.edit({title:project?'Жилой комплекс':'Новый жилой комплекс',fields:[
    {name:'name',label:'Название',value:project?.name},{name:'address',label:'Адрес',value:project?.address},{name:'progress',label:'Готовность строительства, %',type:'number',min:0,max:100,value:project?.progress??0},
  ],save:form=>{
    const name=value(form,'name'),address=value(form,'address')
    if(!name||!address)return 'Укажите название и адрес.'
    workspace.update(current=>({...current,projects:replace(current.projects,{id:project?.id??uid(),name,address,progress:numeric(form,'progress')})}),'Жилой комплекс сохранён')
  }})
}

export function visitEditor(workspace:Workspace, visit?:Visit) {
  workspace.edit({title:visit?'Карточка показа':'Запланировать показ',
    actions:visit&&<button className="button danger" onClick={()=>workspace.edit({title:'Удалить показ?',info:<p>{named(workspace.data.clients,visit.client)} · {named(workspace.data.projects,visit.project)}</p>,submit:'Удалить',save:()=>workspace.update(current=>({...current,visits:current.visits.filter(row=>row.id!==visit.id)}),'Показ удалён')})}>Удалить</button>,
    fields:[
      {name:'client',label:'Клиент',options:optionsOf(workspace.data.clients),value:visit?.client},{name:'project',label:'Объект',options:optionsOf(workspace.data.projects),value:visit?.project},
      {name:'date',label:'Дата',type:'date',value:visit?.date??today()},{name:'time',label:'Время',type:'time',value:visit?.time},
      {name:'status',label:'Статус',options:visitStatuses,value:visit?.status??visitStatuses[1]},
    ],save:form=>{
      const row:Visit={
        id:visit?.id??uid(),client:value(form,'client'),project:value(form,'project'),
        date:value(form,'date'),time:value(form,'time'),status:value(form,'status') as Visit['status'],
      }
      workspace.update(current=>({...current,visits:replace(current.visits,row)}),'Показ сохранён')
    },
  })
}

export function paymentEditor(workspace:Workspace, payment:Payment) {
  const {name,project,number}=paymentDetails(workspace.data,payment)
  workspace.edit({title:'Карточка платежа',info:<p className="record-note">{name} · {project} · квартира № {number}</p>,
    actions:payment.status===paymentStatuses[0]&&!payment.reminded&&<button className="button secondary" onClick={()=>workspace.edit({
      title:'Отметить напоминание?',info:<p>CRM сохранит отметку в базе данных.</p>,submit:'Подтвердить',save:()=>workspace.update(current=>({...current,payments:replace(current.payments,{...payment,reminded:true})}),'Напоминание отмечено'),
    })}>Напомнить</button>,
    fields:[{name:'amount',label:'Сумма, ₸',type:'number',min:1,value:payment.amount},{name:'date',label:'Срок платежа',type:'date',value:payment.date},{name:'status',label:'Статус',options:paymentStatuses,value:payment.status}],
    save:form=>{
      const status=value(form,'status') as Payment['status']
      const amount=numeric(form,'amount')
      const unit=workspace.data.units.find(row=>row.id===payment.unit)
      const deal=workspace.data.deals.find(row=>row.id===unit?.deal)
      const otherPayments=workspace.data.payments.filter(row=>row.unit===payment.unit&&row.id!==payment.id)
      const total=otherPayments.reduce((sum,row)=>sum+row.amount,amount)
      if(deal?.price&&total>deal.price)return 'Сумма платежей превышает цену договора.'
      const paidAt=status===paymentStatuses[1]?payment.paidAt??today():undefined
      const updated={...payment,date:value(form,'date'),amount,status,paidAt}
      workspace.update(current=>({...current,payments:replace(current.payments,updated)}),'Платёж сохранён')
    },
  })
}
