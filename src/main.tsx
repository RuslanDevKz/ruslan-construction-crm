import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Building2, Calendar, ChevronDown, ClipboardList, CreditCard, FileText, LayoutDashboard, MapPin, Menu, Settings as SettingsIcon, UserRound, Users, X } from 'lucide-react'
import '@fontsource-variable/inter'
import './styles.css'
import { expireBookings, initialData, crmName, paymentStatuses, phoneKey, type Data, type Employee, type Task } from './data'
import { Dashboard } from './Dashboard'
import { Bookings, Clients, Deals, Missing, Payments, Properties, Reports, Settings, Tasks, Visits } from './pages'
import { Avatar, Modal, optionsOf, value, type Editor } from './ui'

const navigation = [
  {path:'/', label:'Главная', title:'Главная', subtitle:'Добро пожаловать, Айдана! Обзор отдела продаж', icon:LayoutDashboard},
  {path:'/leads', label:'Заявки и сделки', title:'Заявки и сделки', subtitle:'Работа с обращениями и воронкой продаж', icon:Users},
  {path:'/properties', label:'Квартиры', title:'Квартиры', subtitle:'Каталог жилых комплексов застройщика', icon:Building2},
  {path:'/visits', label:'Показы', title:'Показы', subtitle:'Управление встречами на объектах', icon:MapPin},
  {path:'/bookings', label:'Бронирования', title:'Бронирования', subtitle:'Контроль доступности и сроков брони', icon:Calendar},
  {path:'/payments', label:'Платежи', title:'Платежи', subtitle:'Контроль оплат и сроков', icon:CreditCard},
  {path:'/reports', label:'Отчёт', title:'Отчёт', subtitle:'Показатели работы отдела продаж', icon:FileText},
  {path:'/settings', label:'Настройки', title:'Настройки', subtitle:'Сотрудники и справочники CRM', icon:SettingsIcon},
  {path:'/clients', label:'Клиенты', title:'Клиенты', subtitle:'Контакты клиентов и история сделок', icon:UserRound},
  {path:'/tasks', label:'Задачи', title:'Задачи', subtitle:'Звонки, встречи и следующие действия', icon:ClipboardList},
]
type Page = typeof navigation[number]
const managerPaths = ['/leads','/clients','/properties','/tasks']
const supervisorPaths = [...managerPaths,'/reports','/bookings']
function allowed(employee:Employee|undefined,path:string) {
  if(!employee)return true
  const paths=employee.role==='Администратор'?['/settings']:employee.role==='Руководитель'?supervisorPaths:managerPaths
  return paths.includes(path)
}
function Sidebar({open,close,employee}: {open:boolean;close:()=>void;employee?:Employee}) {
  return <>
    {open&&<button className="mobile-overlay" aria-label="Закрыть меню" onClick={close}/>}
    <aside className={'sidebar'+(open?' is-open':'')}>
      <Link to={employee?.role==='Администратор'?'/settings':employee?'/leads':'/'} className="brand" onClick={close}><Building2/><div><strong>{crmName}</strong><span>Отдел продаж</span></div></Link>
      <nav aria-label="Основная навигация">{navigation.filter(item=>allowed(employee,item.path)).map(({path,label,title,icon:Icon})=><NavLink key={path} to={path} end={path==='/'} onClick={close} title={title}><Icon/><span>{employee?title:label}</span></NavLink>)}</nav>
      <div className="sidebar-footer"><Avatar name={employee?.name??'Айдана Садыкова'} color="solid"/><div><strong>{employee?.name??'Айдана Садыкова'}</strong><small>{employee?.role??'Менеджер по продажам'}</small></div></div>
    </aside>
  </>
}
function Header({page,openMenu,reset,notificationCount,employee,switchMode}: {page:Page|undefined;openMenu:()=>void;reset:()=>void;notificationCount:number;employee?:Employee;switchMode:()=>void}) {
  const [open,setOpen]=useState<'alerts'|'profile'|null>(null)
  const toggle=(item:'alerts'|'profile')=>setOpen(current=>current===item?null:item)
  return <header className="header" onKeyDown={event=>{if(event.key==='Escape')setOpen(null)}}>
    <button className="icon-button menu-button" aria-label="Открыть меню" onClick={openMenu}><Menu/></button>
    <div className="header-title"><h1>{page?.title??crmName}</h1>{page&&<p>{page.subtitle}</p>}</div>
    <div className="header-actions">
      {open&&<button className="popover-dismiss" aria-label="Закрыть выпадающее меню" onClick={()=>setOpen(null)}/>}
      {!employee&&<button className="icon-button notification" aria-label="Уведомления" aria-expanded={open==='alerts'} onClick={()=>toggle('alerts')}><Bell/>{notificationCount>0&&<i/>}</button>}
      <button className="profile" aria-label={'Профиль '+(employee?.name??'Айдана Садыкова')} aria-expanded={open==='profile'} onClick={()=>toggle('profile')}><Avatar name={employee?.name??'Айдана Садыкова'}/><span><strong>{employee?.name??'Айдана Садыкова'}</strong><small>{employee?.role??'Менеджер'}</small></span><ChevronDown/></button>
      {open==='alerts'&&<div className="popover alerts"><strong>Уведомления</strong><Link to="/payments" onClick={()=>setOpen(null)}>Платежи к напоминанию: {notificationCount}</Link><Link to="/tasks" onClick={()=>setOpen(null)}>Открыть задачи</Link><Link to="/bookings" onClick={()=>setOpen(null)}>Посмотреть сроки брони</Link></div>}
      {open==='profile'&&<div className="popover"><strong>{employee?.name??'Айдана Садыкова'}</strong><button onClick={()=>{setOpen(null);switchMode()}}>Сменить демо-роль</button>{!employee&&<><Link to="/settings" onClick={()=>setOpen(null)}>Настройки</Link><button onClick={()=>{setOpen(null);reset()}}>Сбросить демоданные</button><Link to="/login" onClick={()=>setOpen(null)}>Демо-вход</Link></>}</div>}
    </div>
  </header>
}
function Login() {
  const navigate=useNavigate()
  function enter(event:FormEvent<HTMLFormElement>){event.preventDefault();navigate('/')}
  return <main className="login-shell"><section className="panel login">
    <div className="login-logo"><Building2/></div><h1>{crmName}</h1><p>Демонстрационный вход в CRM застройщика</p>
    <form onSubmit={enter}>
      <label>Почта<input type="email" placeholder="Введите электронную почту" required/></label>
      <label>Пароль<input type="password" placeholder="Введите любой демо-пароль" required/></label>
      <button className="button primary">Войти</button>
    </form><Link className="text-button" to="/">На главную</Link>
  </section></main>
}
function App() {
  const [data,setData]=useState(()=>expireBookings(initialData))
  const [editor,setEditor]=useState<{content:Editor;key:number}|null>(null)
  const [notice,setNotice]=useState('')
  const [menu,setMenu]=useState(false)
  const [employeeId,setEmployeeId]=useState('')
  const employee=data.employees.find(row=>row.id===employeeId&&row.access==='Активен')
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
    const timer=setInterval(()=>setData(current=>expireBookings(current)),1000)
    return ()=>clearInterval(timer)
  },[])
  useEffect(()=>{
    if(!menu)return
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenu(false)}
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[menu])

  function update(change:(data:Data)=>Data,message?:string) {
    setData(change)
    if(message)setNotice(message)
  }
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
  const workspace={data:scopedData,update,edit,manager,dealForTask,phoneTaken:(phone:string)=>data.clients.some(row=>phoneKey(row.phone)===phoneKey(phone))}
  function switchMode(){
    edit({title:'Демонстрационная роль',fields:[{name:'employee',label:'Режим',value:employee?.id??'all',options:[
      {value:'all',label:'Полный обзор CRM'},...optionsOf(data.employees.filter(row=>row.access==='Активен').map(row=>({...row,name:row.name+' · '+row.role}))),
    ]}],submit:'Переключить',save:form=>{
      setMenu(false)
      setEmployeeId(value(form,'employee'))
    }})
  }
  const pending=data.payments.filter(item=>item.status===paymentStatuses[0]&&!item.reminded).length
  function remind(){edit({title:'Отправить все напоминания',info:<p>Неоплаченных платежей без отметки: {pending}. Отправка имитируется в CRM.</p>,submit:'Подтвердить',save:()=>update(current=>({...current,payments:current.payments.map(item=>item.status===paymentStatuses[1]?item:{...item,reminded:true})}),'Демо-напоминания отмечены')})}
  function reset(){edit({title:'Сбросить демоданные?',info:<p>Приложение восстановит исходные записи.</p>,submit:'Сбросить',save:()=>update(()=>expireBookings(initialData),'Демоданные восстановлены')})}
  if(location.pathname==='/login')return <Login/>
  if(!allowed(employee,location.pathname))return <Navigate to={employee?.role==='Администратор'?'/settings':'/leads'} replace/>
  return <div className="layout">
    <Sidebar employee={employee} open={menu} close={()=>setMenu(false)}/>
    <div className="main">
      <Header key={location.pathname} page={page} openMenu={()=>setMenu(true)} reset={reset} notificationCount={pending} employee={employee} switchMode={switchMode}/>
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard {...workspace} remind={remind}/>}/>
          <Route path="/leads" element={<Deals {...workspace}/>}/>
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
createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>)
