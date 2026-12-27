import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Building2, Check, ClipboardList, Columns3, List, Plus, Search, Users } from 'lucide-react'
import { TaskBoard, completeTask, useTaskClock } from './TaskBoard'
import { taskLane } from './taskSchedule'
import { Kanban } from './Kanban'
import { Link, useSearchParams } from 'react-router-dom'
import { displayDate, paymentDetails, paymentStatuses, phoneKey, receivedDate, ruDate, sources, stages, tenge, today, unitStatuses, visitStatuses, type Deal, type Task } from './data'
import { bookingEditor, clientEditor, dealEditor, employeeEditor, latestComment, named, paymentEditor, projectEditor, taskEditor, taskStatuses, unitEditor, visitEditor, type Workspace } from './editors'
import { Badge, DataTable, Filter, ListPanel, optionsOf, Options, PanelHeading, Person, value } from './ui'

const matches = (query:string,...parts:string[]) => parts.join(' ').toLowerCase().includes(query.trim().toLowerCase())
const matchesPerson = (query:string,name:string,phone:string) => matches(query,name,phone)||Boolean(phoneKey(query)&&phoneKey(phone).includes(phoneKey(query)))
function useQuery() {
  const [query,setQuery] = useState('')
  const [filters,setFilters] = useState<Record<string,string>>({})
  const filter = (key:string) => filters[key]??''
  const change = (key:string) => (input:string)=>setFilters(current=>({...current,[key]:input}))
  return {query,setQuery,filter,change,key:JSON.stringify([query,filters])}
}
const projectColumn = (workspace:Workspace) => ({label:'ЖК',render:(row:{project:string})=>named(workspace.data.projects,row.project)})
const staffColumn = (workspace:Workspace) => ({label:'Ответственный',render:(row:{manager:string})=>named(workspace.data.employees,row.manager)})

export function Deals({notify,...workspace}:Workspace & {notify:(message:string)=>void}) {
  const {data}=workspace
  const [params,setParams]=useSearchParams()
  const stageIndex=params.get('stage')
  const stage=stageIndex===null?'':(['Новая заявка','Связались','Подбор','Бронь'][Number(stageIndex)]??(stages.includes(stageIndex as Deal['stage'])?stageIndex:''))
  const {query,setQuery,filter,change,key}=useQuery()
  // Existing dashboard links with a stage open the filtered table.
  const list=params.get('view')==='list'||!!stage
  const rows=data.deals.filter(row=>{
    if(row.archived)return false
    if(filter('project')&&row.project!==filter('project'))return false
    if(filter('manager')&&row.manager!==filter('manager'))return false
    if(list&&stage&&row.stage!==stage)return false
    if(list&&filter('source')&&row.source!==filter('source'))return false
    if(!query.trim())return true
    const client=data.clients.find(person=>person.id===row.client)
    const unit=data.units.find(u=>u.deal===row.id)
    return matchesPerson(query,row.contactName??'',row.contactPhone??'')||matchesPerson(query,client?.name??'',client?.phone??'')||
      matches(query,named(data.projects,row.project),unit?.number??'',row.contract??'')
  })
  return <>
    <nav className="deal-views" aria-label="Отображение сделок">
      <Link to="/leads" aria-current={!list?'page':undefined}><Columns3 size={17}/>Доска сделок</Link>
      <Link to={list?'?'+params.toString():'?view=list'} aria-current={list?'page':undefined}><List size={18}/>Список</Link>
    </nav>
    {!list?<div>
      <div className="toolbar board-tools">
        <label className="search"><Search size={17}/><input type="search" placeholder="Имя, телефон, квартира" aria-label="Поиск сделок" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        {!workspace.manager&&<Filter label="Все менеджеры" options={optionsOf(data.employees)} value={filter('manager')} onChange={change('manager')}/>}
        <Filter label="Все ЖК" options={optionsOf(data.projects)} value={filter('project')} onChange={change('project')}/>
        <button className="button primary" onClick={()=>dealEditor(workspace)}><Plus size={17}/>Новая заявка</button>
      </div>
      <Kanban {...workspace} rows={rows} notify={notify}/>
    </div>:<ListPanel title="Все сделки" subtitle="Заявки, этапы продаж и следующие действия" add={()=>dealEditor(workspace)} addLabel="Новая заявка" query={query} onSearch={setQuery} placeholder="Имя или телефон" filters={<>
      <Filter label="Все этапы" value={stage} onChange={stage=>setParams(stage?{view:'list',stage}:{view:'list'})} options={[...stages]}/>
      <Filter label="Все ЖК" value={filter('project')} onChange={change('project')} options={optionsOf(data.projects)}/>
      <Filter label="Все источники" value={filter('source')} onChange={change('source')} options={sources}/>
      <Filter label="Все менеджеры" value={filter('manager')} onChange={change('manager')} options={optionsOf(data.employees)}/>
    </>}>
      <DataTable key={key+stage} rows={rows} edit={deal=>dealEditor(workspace,deal)} columns={[
        {label:'Клиент',render:row=>{const client=data.clients.find(person=>person.id===row.client);const comment=latestComment(row);return <button className="person-button" onClick={()=>dealEditor(workspace,row)}><Person name={row.contactName??client?.name??'—'} detail={row.contactPhone??client?.phone}/>{comment&&<small className="table-detail deal-comment" title={comment}>{comment}</small>}</button>}},
        {label:'Источник',render:row=><>{row.source}{row.repeat&&<small className="badge repeat">Повторное обращение</small>}</>},{label:'Поступила',render:receivedDate},projectColumn(workspace),{label:'Этап',render:row=><Badge>{row.stage}</Badge>},staffColumn(workspace),
        {label:'Ближайшая задача',render:row=>{const task=data.tasks.filter(task=>task.deal===row.id&&task.status==='Открыта').sort((a,b)=>a.due.localeCompare(b.due))[0];return task?<button className="text-button" onClick={()=>taskEditor(workspace,task)}>{task.title}<small className="table-detail">{ruDate(task.due)}</small></button>:'—'}},
        {label:'Бронь до',render:row=>ruDate(data.units.find(unit=>unit.deal===row.id)?.until)},
      ]}/>
    </ListPanel>}
  </>
}

export function Clients(workspace:Workspace) {
  const {data}=workspace
  const {query,setQuery,filter,change,key}=useQuery()
  const rows=data.clients.filter(row=>matchesPerson(query,row.name,row.phone)&&(!filter('manager')||row.manager===filter('manager')))
  return <ListPanel title="Клиентская база" subtitle="Контакты и связанные сделки" add={()=>clientEditor(workspace)} addLabel="Новый клиент" query={query} onSearch={setQuery} placeholder="Имя или телефон" filters={<Filter label="Все менеджеры" value={filter('manager')} onChange={change('manager')} options={optionsOf(data.employees)}/>}>
    <DataTable key={key} rows={rows} edit={row=>clientEditor(workspace,row)} columns={[
      {label:'Клиент',render:row=><button className="person-button" onClick={()=>clientEditor(workspace,row)}><Person name={row.name} detail={row.phone}/></button>},
      {label:'Почта',render:row=>row.email||'—'},staffColumn(workspace),{label:'Последний контакт',render:row=>ruDate(row.contact)},
      {label:'Сделки',render:row=>data.deals.filter(deal=>deal.client===row.id&&!deal.archived).length},
    ]}/>
  </ListPanel>
}

export function Properties(workspace:Workspace) {
  const {data}=workspace
  const {query,setQuery,filter,change,key}=useQuery()
  const rows=data.units.filter(row=>matches(query,row.number)&&(!filter('project')||row.project===filter('project'))&&(!filter('block')||row.block===filter('block'))&&(!filter('rooms')||String(row.rooms)===filter('rooms'))&&(!filter('floor')||String(row.floor)===filter('floor'))&&(!filter('areaMin')||row.area>=Number(filter('areaMin')))&&(!filter('areaMax')||row.area<=Number(filter('areaMax')))&&(!filter('status')||row.status===filter('status'))&&(!filter('min')||row.price>=Number(filter('min')))&&(!filter('max')||row.price<=Number(filter('max'))))
  const distinct=(field:'block'|'rooms'|'floor')=>[...new Set(data.units.map(row=>String(row[field])))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
  return <ListPanel title="Каталог квартир" subtitle="Наличие, цены и параметры квартир" add={workspace.manager?undefined:()=>unitEditor(workspace)} addLabel="Добавить квартиру" query={query} onSearch={setQuery} placeholder="Номер квартиры" filters={<>
    <Filter label="Все ЖК" value={filter('project')} onChange={change('project')} options={optionsOf(data.projects)}/>
    <Filter label="Все корпуса" value={filter('block')} onChange={change('block')} options={distinct('block')}/>
    <Filter label="Любая комнатность" value={filter('rooms')} onChange={change('rooms')} options={distinct('rooms')}/>
    <Filter label="Все этажи" value={filter('floor')} onChange={change('floor')} options={distinct('floor')}/>
    <Filter label="Все статусы" value={filter('status')} onChange={change('status')} options={unitStatuses}/>
    {[['min','Цена от, ₸'],['max','Цена до, ₸'],['areaMin','Площадь от, м²'],['areaMax','Площадь до, м²']].map(([id,label])=><input key={id} className="range-input" type="number" min={0} aria-label={label} placeholder={label} value={filter(id)} onChange={event=>change(id)(event.target.value)}/>)}
  </>}>
    <DataTable key={key} rows={rows} edit={workspace.manager?undefined:row=>unitEditor(workspace,row)} columns={[
      {label:'Квартира',render:row=>workspace.manager?<strong>№ {row.number}</strong>:<button className="text-button" onClick={()=>unitEditor(workspace,row)}>№ {row.number}</button>},
      projectColumn(workspace),{label:'Корпус',render:row=>row.block},{label:'Этаж',render:row=>row.floor},{label:'Комнат',render:row=>row.rooms},
      {label:'Площадь',render:row=>row.area.toLocaleString('ru-KZ')+' м²'},{label:'Цена',render:row=><strong>{tenge(row.price)}</strong>},{label:'Статус',render:row=><Badge>{row.status}</Badge>},
    ]}/>
  </ListPanel>
}

export function Bookings(workspace:Workspace) {
  const {data}=workspace
  const {query,setQuery,filter,change,key}=useQuery()
  const rows=data.units.filter(unit=>unit.status==='В брони'&&(!filter('project')||unit.project===filter('project'))&&matches(query,unit.number,named(data.clients,data.deals.find(deal=>deal.id===unit.deal)?.client)))
  const open=(id?:string)=>{const deal=data.deals.find(row=>row.id===id);if(deal)bookingEditor(workspace,deal)}
  return <ListPanel title="Активные брони" subtitle="Квартиры, клиенты и сроки по времени Астаны" query={query} onSearch={setQuery} placeholder="Клиент или номер квартиры" filters={<>
    <Filter label="Все ЖК" value={filter('project')} onChange={change('project')} options={optionsOf(data.projects)}/>
    <Link to="/leads" className="button secondary">Открыть сделки</Link>
  </>}>
    <DataTable key={key} rows={rows} edit={row=>open(row.deal)} columns={[
      {label:'Квартира',render:row=><button className="text-button" onClick={()=>open(row.deal)}>№ {row.number}</button>},projectColumn(workspace),
      {label:'Клиент',render:row=>named(data.clients,data.deals.find(deal=>deal.id===row.deal)?.client)},
      {label:'Срок брони',render:row=>ruDate(row.until)},{label:'Статус',render:row=><Badge>{row.status}</Badge>},
    ]}/>
  </ListPanel>
}

export function Tasks({notify,...workspace}:Workspace & {notify:(text:string)=>void}) {
  const {data}=workspace
  const [params]=useSearchParams()
  const list=params.get('view')==='list'
  const now=useTaskClock()
  const {query,setQuery,filter,change,key}=useQuery()
  const client=(row:Task)=>workspace.dealForTask(row)?.clientName??'—'
  const overdue=(row:Task)=>taskLane(row,now)==='Просроченные'
  const rows=data.tasks.filter(row=>
    matches(query,row.title,client(row))&&
    (!filter('manager')||row.manager===filter('manager'))&&
    (!filter('status')||(filter('status')==='Просрочена'?overdue(row):row.status===filter('status')))&&
    (!filter('date')||row.due?.startsWith(filter('date')))
  ).sort((a,b)=>(a.due||'').localeCompare(b.due||''))
  const bookingAlerts=data.units.filter(unit=>unit.status==='В брони'&&unit.until&&Date.parse(unit.until+'+05:00')<=Date.now()+48*3600000)
    .flatMap(unit=>{
      const deal=data.deals.find(row=>row.id===unit.deal&&!row.archived)
      return deal?[{unit,deal}]:[]
    }).sort((a,b)=>(a.unit.until??'').localeCompare(b.unit.until??''))
  const filters=<>
    {!workspace.manager&&<Filter label="Все менеджеры" value={filter('manager')} onChange={change('manager')} options={optionsOf(data.employees)}/>}
    <Filter label="Все статусы" value={filter('status')} onChange={change('status')} options={[...taskStatuses,'Просрочена']}/>
    <input type="date" aria-label="Срок задачи" value={filter('date')} onChange={event=>change('date')(event.target.value)}/>
  </>
  return <div className="page-stack task-page">
    <nav className="deal-views" aria-label="Отображение задач">
      <Link to="/tasks" aria-current={!list?'page':undefined}><Columns3 size={17}/>Доска задач</Link>
      <Link to="?view=list" aria-current={list?'page':undefined}><List size={18}/>Список</Link>
    </nav>
    {!list?<div className="task-workspace">
      <div className="toolbar board-tools">
        <label className="search"><Search size={17}/><input type="search" placeholder="Задача или клиент" aria-label="Задача или клиент" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        {filters}
        <button className="button primary" onClick={()=>taskEditor(workspace)}><Plus size={17}/>Добавить задачу</button>
      </div>
      <TaskBoard workspace={workspace} rows={rows} now={now} notify={notify}/>
    </div>:<ListPanel title="Список задач" subtitle="Звонки, встречи и сроки по времени Астаны" add={()=>taskEditor(workspace)} addLabel="Добавить задачу" query={query} onSearch={setQuery} placeholder="Задача или клиент" filters={filters}>
    <DataTable key={key} rows={rows} edit={row=>taskEditor(workspace,row)} actions={row=>row.status==='Открыта'&&<button className="icon-button done" aria-label="Выполнено" title="Выполнено" onClick={()=>completeTask(workspace,row)}><Check size={18}/></button>} columns={[
      {label:'Действие',render:row=><button className="text-button" onClick={()=>taskEditor(workspace,row)}>{row.title}</button>},
      {label:'Клиент',render:client},{label:'Сделка',render:row=>{
        const deal=workspace.dealForTask(row)?.deal
        if(!deal)return '—'
        const project=named(data.projects,deal.project)
        return deal.archived||(workspace.manager&&deal.manager!==workspace.manager)?project:<button className="text-button" onClick={()=>dealEditor(workspace,deal)}>{project}</button>
      }},
      {label:'Срок',render:row=>ruDate(row.due)},staffColumn(workspace),{label:'Статус',render:row=><Badge>{overdue(row)?'Просрочена':row.status}</Badge>},
    ]}/>
  </ListPanel>}
  {bookingAlerts.length>0&&<ListPanel title="Брони истекают" subtitle="Ближайшие 48 часов"><DataTable rows={bookingAlerts.map(item=>({...item,id:item.unit.id}))} columns={[
    {label:'Квартира',render:row=><button className="text-button" onClick={()=>dealEditor(workspace,row.deal)}>№ {row.unit.number}</button>},
    {label:'Клиент',render:row=>named(data.clients,row.deal.client)},
    {label:'Срок брони',render:row=>ruDate(row.unit.until)},
  ]}/></ListPanel>}
  </div>
}

export function Visits(workspace:Workspace) {
  const {data,edit}=workspace
  const [params,setParams]=useSearchParams()
  const selected=data.visits.find(row=>row.id===params.get('record'))
  const {query,setQuery,filter,change,key}=useQuery()
  const opened=useRef<string|null>(null)
  useEffect(()=>{
    if(!selected){opened.current=null;return}
    if(opened.current===selected.id)return
    opened.current=selected.id
    visitEditor(workspace,selected)
    setParams({}, {replace:true})
  },[selected,edit,setParams])
  return <ListPanel title="Показы объектов" subtitle="Расписание показов и подтверждения" add={()=>visitEditor(workspace)} addLabel="Запланировать показ" query={query} onSearch={setQuery} placeholder="Клиент или объект" filters={<Filter label="Все статусы" options={visitStatuses} value={filter('status')} onChange={change('status')}/>}>
    <DataTable key={key} rows={data.visits.filter(row=>matches(query,named(data.clients,row.client),named(data.projects,row.project))&&(!filter('status')||filter('status')===row.status))} edit={row=>visitEditor(workspace,row)} columns={[
      {label:'Клиент',render:row=><Person name={named(data.clients,row.client)}/>},{label:'Объект',render:row=>named(data.projects,row.project)},{label:'Дата',render:row=>displayDate(row.date)},{label:'Время',render:row=>row.time},{label:'Статус',render:row=><Badge>{row.status}</Badge>},
    ]}/>
  </ListPanel>
}

export function Payments(workspace:Workspace) {
  const {data,edit}=workspace
  const [params,setParams]=useSearchParams()
  const selected=data.payments.find(row=>row.id===params.get('record'))
  const {query,setQuery,filter,change,key}=useQuery()
  const opened=useRef<string|null>(null)
  useEffect(()=>{
    if(!selected){opened.current=null;return}
    if(opened.current===selected.id)return
    opened.current=selected.id
    paymentEditor(workspace,selected)
    setParams({}, {replace:true})
  },[selected,edit,setParams])
  return <ListPanel title="График платежей" subtitle="Сроки оплаты и отметки о напоминаниях" query={query} onSearch={setQuery} placeholder="Клиент, объект или квартира" filters={<Filter label="Все статусы" options={paymentStatuses} value={filter('status')} onChange={change('status')}/>}>
    <DataTable key={key} rows={data.payments.map(row=>({...row,details:paymentDetails(data,row)})).filter(row=>matches(query,row.details.name,row.details.project,row.details.number)&&(!filter('status')||filter('status')===row.status))} edit={row=>paymentEditor(workspace,row)} columns={[
      {label:'Клиент',render:row=><Person name={row.details.name}/>},{label:'Объект',render:row=>row.details.project},{label:'Квартира',render:row=>'№ '+row.details.number},
      {label:'Сумма',render:row=><strong>{tenge(row.amount)}</strong>},{label:'Срок',render:row=>displayDate(row.date)},{label:'Статус',render:row=><Badge>{row.status}</Badge>},
      {label:'Напоминание',render:row=>row.reminded?'Отмечено':'—'},
    ]}/>
  </ListPanel>
}

export function Reports({data}:Workspace) {
  const date=new Date(today()+'T00:00Z')
  date.setUTCDate(1)
  const [report,setReport]=useState({from:date.toISOString().slice(0,10),to:today(),project:'',manager:''})
  const [error,setError]=useState('')
  const within=(day?:string)=>Boolean(day&&day>=report.from&&day<=report.to)
  const rows=data.deals.filter(row=>!row.archived&&(!report.project||row.project===report.project)&&(!report.manager||row.manager===report.manager))
  const events=[['Заявки','created'],['Брони','bookings'],['Договоры','signed'],['Отказы','refusedAt']] as const
  const count=(deals:Deal[],key:typeof events[number][1])=>deals.reduce((total,row)=>total+(key==='bookings'?(row.bookings??[]).filter(within).length:Number(within(row[key]))),0)
  const grouped=data.projects.filter(project=>!report.project||project.id===report.project).map(project=>({id:project.id,project:project.name,rows:rows.filter(row=>row.project===project.id)}))
  const reasons=new Map<string,number>()
  for(const row of rows)if(within(row.refusedAt)&&row.reason)reasons.set(row.reason,(reasons.get(row.reason)??0)+1)
  function apply(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const from=value(form,'from'),to=value(form,'to')
    if(from>to){setError('Начало периода должно быть раньше окончания.');return}
    setError('')
    setReport({from,to,project:value(form,'project'),manager:value(form,'manager')})
  }
  return <div className="page-stack">
    <section className="panel list-panel"><PanelHeading title="Воронка продаж" subtitle="События по дате заявки, бронирования, договора или отказа"/>
      <form className="toolbar report-filters" onSubmit={apply}>
        <label>С<input name="from" type="date" defaultValue={report.from} required/></label><label>По<input name="to" type="date" defaultValue={report.to} required/></label>
        <label>Жилой комплекс<select name="project"><option value="">Все ЖК</option><Options options={optionsOf(data.projects)}/></select></label>
        <label>Менеджер<select name="manager"><option value="">Все менеджеры</option><Options options={optionsOf(data.employees)}/></select></label><button className="button primary">Показать</button>
      </form>{error&&<p className="form-error" role="alert">{error}</p>}
      <div className="report-summary">{events.map(([label,key])=><div key={key}><span>{label}</span><strong>{count(rows,key)}</strong></div>)}</div>
      <DataTable rows={grouped} columns={[{label:'Жилой комплекс',render:row=>row.project},...events.map(([label,key])=>({label,render:(group:typeof grouped[number])=>count(group.rows,key)}))]}/>
    </section>
    <ListPanel title="Причины отказов" subtitle="Распределение за выбранный период"><DataTable rows={[...reasons].map(([id,total])=>({id,total}))} columns={[{label:'Причина',render:row=>row.id},{label:'Количество',render:row=>row.total}]}/></ListPanel>
  </div>
}

export function Settings(workspace:Workspace) {
  const {data}=workspace
  const [tab,setTab]=useState('employees')
  const [query,setQuery]=useState('')
  const employees=tab==='employees'
  function select(next:string){setTab(next);setQuery('')}
  return <div className="page-stack">
    <div className="settings-tabs" role="group" aria-label="Раздел настроек"><button className={employees?'selected':''} aria-pressed={employees} onClick={()=>select('employees')}><Users/> Сотрудники</button><button className={!employees?'selected':''} aria-pressed={!employees} onClick={()=>select('projects')}><Building2/> Жилые комплексы</button></div>
    {employees?<ListPanel title="Сотрудники" subtitle="Роли и статусы доступа" add={()=>employeeEditor(workspace)} addLabel="Добавить сотрудника" query={query} onSearch={setQuery} placeholder="Имя или электронная почта">
      <DataTable key={query} rows={data.employees.filter(row=>matches(query,row.name,row.email))} edit={row=>employeeEditor(workspace,row)} columns={[
        {label:'Имя',render:row=><Person name={row.name} detail={row.email}/>},{label:'Роль',render:row=>row.role},{label:'Доступ',render:row=><Badge>{row.access}</Badge>},
      ]}/>
    </ListPanel>:<ListPanel title="Жилые комплексы" subtitle="Справочник проектов застройщика" add={()=>projectEditor(workspace)} addLabel="Добавить ЖК" query={query} onSearch={setQuery} placeholder="Название или адрес">
      <DataTable key={query} rows={data.projects.filter(row=>matches(query,row.name,row.address))} edit={row=>projectEditor(workspace,row)} columns={[
        {label:'Объект',render:row=><strong>{row.name}</strong>},{label:'Адрес',render:row=>row.address},
        {label:'Квартиры в каталоге',render:row=>data.units.filter(unit=>unit.project===row.id).length},
      ]}/>
    </ListPanel>}
  </div>
}

export function Missing() {
  return <section className="panel missing"><ClipboardList size={32}/><h2>Страница не найдена</h2><Link className="button primary" to="/">На главную</Link></section>
}
