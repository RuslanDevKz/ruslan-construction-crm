import { demoMode, useCrm } from './useCrm'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Bell, BriefcaseBusiness, Building2, Calendar, ChevronDown, ClipboardList, Columns3, CreditCard, FileText, LayoutDashboard, MapPin, Menu, Search, Settings as SettingsIcon, Users, X } from 'lucide-react'
import '@fontsource-variable/inter'
import './styles.css'
import './theme.css'
import {Kanban} from './Kanban'
import {clientEditor,dealEditor,unitEditor,named,type Workspace} from './editors'
import { company, crmName, paymentStatuses, phoneKey, type Employee, type Task } from './data'
import { Dashboard } from './Dashboard'
import { Bookings, Clients, Deals, Missing, Payments, Properties, Reports, Settings, Tasks, Visits } from './pages'
import { Avatar, Modal, type Editor } from './ui'

const navigation = [
  {path:'/', label:'Обзор', title:'Обзор CRM', subtitle:'Добро пожаловать! Обзор отдела продаж', icon:LayoutDashboard},
  {path:'/leads', label:'Заявки и сделки', title:'Заявки и сделки', subtitle:'Работа с обращениями и воронкой продаж', icon:BriefcaseBusiness},
  {path:'/kanban', label:'Канбан', title:'Канбан', subtitle:'Сделки по этапам продаж', icon:Columns3},
  {path:'/clients', label:'Клиенты', title:'Клиенты', subtitle:'Контакты клиентов и история сделок', icon:Users},
  {path:'/properties', label:'Квартиры', title:'Квартиры', subtitle:'Каталог жилых комплексов застройщика', icon:Building2},
  {path:'/visits', label:'Показы', title:'Показы', subtitle:'Управление встречами на объектах', icon:MapPin},
  {path:'/bookings', label:'Бронирования', title:'Бронирования', subtitle:'Контроль доступности и сроков брони', icon:Calendar},
  {path:'/payments', label:'Платежи', title:'Платежи', subtitle:'Контроль оплат и сроков', icon:CreditCard},
  {path:'/tasks', label:'Задачи', title:'Задачи', subtitle:'Звонки, встречи и следующие действия', icon:ClipboardList},
  {path:'/reports', label:'Отчёт', title:'Отчёт', subtitle:'Показатели работы отдела продаж', icon:FileText},
  {path:'/settings', label:'Настройки', title:'Настройки', subtitle:'Сотрудники и справочники CRM', icon:SettingsIcon},
]
type Page = typeof navigation[number]
const managerPaths = ['/leads','/kanban','/clients','/properties','/tasks']
const supervisorPaths = [...managerPaths,'/reports','/bookings']
function allowed(employee:Employee|undefined,path:string) {
  if(!employee||employee.role==='Владелец')return true
  const paths=employee.role==='Администратор'?['/settings']:employee.role==='Руководитель'?supervisorPaths:managerPaths
  return paths.includes(path)
}
function Sidebar({open,close,employee}: {open:boolean;close:()=>void;employee?:Employee}) {
  return <>
    {open&&<button className="mobile-overlay" aria-label="Закрыть меню" onClick={close}/>}
    <aside className={'sidebar'+(open?' is-open':'')}>
      <Link to={employee?.role==='Администратор'?'/settings':employee?.role==='Владелец'?'/':'/leads'} className="brand" onClick={close}><Building2/><div><strong>{company}</strong><span>CRM отдела продаж</span></div></Link>
      <nav aria-label="Основная навигация">{navigation.filter(item=>allowed(employee,item.path)).map(({path,label,title,icon:Icon})=><NavLink key={path} to={path} end={path==='/'} onClick={close} title={title}><Icon/><span>{employee?.role==='Владелец'?label:title}</span></NavLink>)}</nav>
      <div className="city" aria-hidden="true"/>
      <div className="sidebar-footer"><Avatar name={employee?.name??crmName} color="solid"/><div><strong>{employee?.name??crmName}</strong><small>{employee?.role??'Менеджер по продажам'}</small></div></div>
    </aside>
  </>
}
function QuickSearch({workspace:w}:{workspace:Workspace}){
  const [value,setValue]=useState('')
  const [open,setOpen]=useState(false)
  const term=value.trim().toLowerCase()
  const digits=phoneKey(term)
  const {clients,deals,units,projects}=w.data
  const people=term?clients.filter(c=>c.name.toLowerCase().includes(term)||(digits&&phoneKey(c.phone).includes(digits))):[]
  const results=term?[
    ...people.slice(0,3).map(c=>({key:'client'+c.id,title:c.name,hint:'Клиент · '+c.phone,show:()=>clientEditor(w,c)})),
    ...deals.filter(d=>!d.archived&&(people.some(c=>c.id===d.client)||named(projects,d.project).toLowerCase().includes(term)||d.contract?.toLowerCase().includes(term)))
      .slice(0,3).map(d=>({key:'deal'+d.id,title:named(clients,d.client),hint:d.stage+' · '+named(projects,d.project),show:()=>dealEditor(w,d)})),
    ...units.filter(u=>(u.number+' '+named(projects,u.project)).toLowerCase().includes(term))
      .slice(0,3).map(u=>({key:'unit'+u.id,title:'Квартира № '+u.number,hint:named(projects,u.project),show:()=>unitEditor(w,u)})),
  ]:[]
  return <div className="quick" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
    <label className="search"><Search size={17}/><input type="search" aria-label="Поиск по CRM" placeholder="Поиск по клиентам, заявкам, квартирам…" value={value}
      onFocus={()=>setOpen(true)} onChange={e=>{setOpen(true);setValue(e.target.value)}}/></label>
    {open&&term&&<div className="popover">{results.length?results.map(r=><button key={r.key} onClick={()=>{setOpen(false);setValue('');r.show()}}>
      {r.title}<small>{r.hint}</small></button>):'Ничего не найдено'}</div>}
  </div>
}
function Header({workspace,page,openMenu,notificationCount,employee,switchMode}: {workspace:Workspace;page:Page|undefined;openMenu:()=>void;notificationCount:number;employee?:Employee;switchMode:()=>void}) {
  const [open,setOpen]=useState<'alerts'|'profile'|null>(null)
  const toggle=(item:'alerts'|'profile')=>setOpen(current=>current===item?null:item)
  return <header className="header" onKeyDown={event=>{if(event.key==='Escape')setOpen(null)}}>
    <button className="icon-button menu-button" aria-label="Открыть меню" onClick={openMenu}><Menu/></button>
    <div className="header-title"><h1>{page?.title??crmName}</h1>{page&&<p>{page.subtitle}</p>}</div>
    {employee?.role==='Владелец'&&page?.path==='/'&&<QuickSearch workspace={workspace}/>}
    <div className="header-actions">
      {open&&<button className="popover-dismiss" aria-label="Закрыть выпадающее меню" onClick={()=>setOpen(null)}/>}
      {employee?.role==='Владелец'&&<button className="icon-button notification" aria-label="Уведомления" aria-expanded={open==='alerts'} onClick={()=>toggle('alerts')}><Bell/>{notificationCount>0&&<i/>}</button>}
      <button className="profile" aria-label={'Профиль '+(employee?.name??crmName)} aria-expanded={open==='profile'} onClick={()=>toggle('profile')}><Avatar name={employee?.name??crmName}/><span><strong>{employee?.name??crmName}</strong><small>{employee?.role??'Менеджер'}</small></span><ChevronDown/></button>
      {open==='alerts'&&<div className="popover alerts"><strong>Уведомления</strong><Link to="/payments" onClick={()=>setOpen(null)}>Платежи к напоминанию: {notificationCount}</Link><Link to="/tasks" onClick={()=>setOpen(null)}>Открыть задачи</Link><Link to="/bookings" onClick={()=>setOpen(null)}>Посмотреть сроки брони</Link></div>}
      {open==='profile'&&<div className="popover"><strong>{employee?.name??crmName}</strong><button onClick={()=>{setOpen(null);switchMode()}}>Выйти</button></div>}
    </div>
  </header>
}
function Login({setup}:{setup:boolean}) {
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function enter(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    const input=new FormData(event.currentTarget)
    setBusy(true)
    try{
      const response=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:setup?'setup':'login',email:input.get('email'),password:input.get('password')})})
      if(response.ok){window.location.replace(window.location.pathname==='/login'?'/':window.location.href);return}
      setError(response.status===429?'Повторите через минуту.':setup?'Укажите отдельную почту владельца или обновите страницу.':'Проверьте почту, пароль и доступ.')
    }catch{setError('Нет связи с сервером.')}
    finally{setBusy(false)}
  }
  return <main className="login-shell"><section className="panel login">
    <div className="login-logo"><Building2/></div><h1>{crmName}</h1><p>{setup?'Создайте аккаунт владельца CRM':'Вход в CRM застройщика'}</p>
    <form onSubmit={enter}>
      <label>Почта<input name="email" autoComplete="username" type="email" placeholder="Введите электронную почту" required/></label>
      <label>Пароль<input name="password" type="password" minLength={setup?12:1} maxLength={256} autoComplete={setup?'new-password':'current-password'} placeholder={setup?'Минимум 12 символов':'Введите пароль'} required/></label>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <button disabled={busy} className="button primary">{setup?'Создать аккаунт':'Войти'}</button>
    </form>
  </section></main>
}
function App() {
  const [notice,setNotice]=useState('')
  const {data,status,update,user:employee,auth,logout,removeClient}=useCrm(setNotice)
  const [editor,setEditor]=useState<{content:Editor;key:number}|null>(null)

  const [menu,setMenu]=useState(false)
  const manager=employee?.role==='Менеджер'?employee.id:undefined
  const location=useLocation()
  const page=navigation.find(item=>item.path===location.pathname)
  useEffect(()=>{window.scrollTo(0,0)},[location.pathname])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),3400)
    return ()=>clearTimeout(timer)
  },[notice])

  useEffect(()=>{
    if(!menu)return
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenu(false)}
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[menu])


  const edit=useCallback((content:Editor)=>setEditor(current=>({content,key:(current?.key??0)+1})),[])
  const scopedData=manager?{
    ...data,
    employees:data.employees.filter(row=>row.id===manager),
    clients:data.clients.filter(row=>row.manager===manager||data.deals.some(deal=>!deal.archived&&deal.manager===manager&&deal.client===row.id)),
    deals:data.deals.filter(row=>row.manager===manager),
    tasks:data.tasks.filter(row=>row.manager===manager),
  }:data
  function dealForTask(task:Task){
    if(manager&&task.manager!==manager)return
    const deal=data.deals.find(row=>row.id===task.deal)
    if(deal)return {deal,clientName:data.clients.find(row=>row.id===deal.client)?.name??'—'}
  }
  const workspace={demoMode,data:scopedData,removeClient:manager?undefined:removeClient,update,edit,manager,dealForTask,phoneTaken:(phone:string)=>data.clients.some(row=>phoneKey(row.phone)===phoneKey(phone))}
  const pending=data.payments.filter(item=>item.status===paymentStatuses[0]&&!item.reminded).length
  function remind(){edit({title:'Отправить все напоминания',info:<p>Неоплаченных платежей без отметки: {pending}. Будет сохранена отметка без внешней отправки.</p>,submit:'Подтвердить',save:()=>update(current=>({...current,payments:current.payments.map(item=>item.status===paymentStatuses[1]?item:{...item,reminded:true})}),'Напоминания отмечены')})}

  if(auth)return <Login setup={auth==='setup'}/>
  if(employee&&location.pathname==='/login')return <Navigate to='/' replace/>
  if(status)return <main className="main-content"><p>{status}</p>{status!=="Загрузка CRM…"&&<button onClick={()=>window.location.reload()}>Обновить страницу</button>}</main>
  if(!allowed(employee,location.pathname))return <Navigate to={employee?.role==='Администратор'?'/settings':'/leads'} replace/>
  return <div className="layout">
    <Sidebar employee={employee} open={menu} close={()=>setMenu(false)}/>
    <div className="main">
      <Header workspace={workspace} key={location.pathname} page={page} openMenu={()=>setMenu(true)} notificationCount={pending} employee={employee} switchMode={logout}/>
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard {...workspace} remind={remind}/>}/>
          <Route path="/leads" element={<Deals {...workspace}/>}/>
          <Route path="/kanban" element={<Kanban {...workspace} notify={setNotice}/>}/>
          <Route path="/clients" element={<Clients {...workspace}/>}/>
          <Route path="/properties" element={<Properties {...workspace}/>}/>
          <Route path="/visits" element={<Visits {...workspace}/>}/>
          <Route path="/bookings" element={<Bookings {...workspace}/>}/>
          <Route path="/payments" element={<Payments {...workspace}/>}/>
          <Route path="/tasks" element={<Tasks {...workspace}/>}/>
          <Route path="/reports" element={<Reports {...workspace}/>}/>
          <Route path="/settings" element={<Settings {...workspace}/>}/>
          <Route path="*" element={<Missing/>}/>
        </Routes>
      </main>
    </div>
    {editor&&<Modal key={editor.key} editor={editor.content} close={()=>setEditor(null)}/>}
    <div className="toast-region" role="status">{notice&&<div className="toast">{notice}<button className="icon-button" aria-label="Закрыть сообщение" onClick={()=>setNotice('')}><X size={16}/></button></div>}</div>
  </div>
}
createRoot(document.getElementById('root')!).render(<BrowserRouter basename={demoMode?'/demo':'/'}><App/></BrowserRouter>)

