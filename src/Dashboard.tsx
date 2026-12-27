import { ArrowDown, ArrowUp, Building2, Calendar, CircleAlert, CircleCheck, Clock, House, Mail, MapPin, Phone, TrendingUp, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { daysUntil, displayDate, millions, monthDate, paymentDetails, paymentStatuses, stages, tenge, today, visitStatuses, type Payment } from './data'
import { dealEditor, named, type Workspace } from './editors'
import { Avatar, Badge, PanelHeading } from './ui'

const Overview = lazy(() => import('./Overview'))
const Revenue = lazy(() => import('./Revenue'))
const pipeline = [
  {stage:stages[0],color:'var(--primary)',limit:3},
  {stage:stages[1],color:'var(--lilac)',limit:2},
  {stage:stages[2],color:'var(--violet)',limit:3},
  {stage:stages[3],color:'var(--hover)',limit:2},
]
function Metric({label,value,change,detail,icon:Icon,color,to}: {label:string;value:string|number;change?:number;detail:string;icon:typeof Users;color:string;to:string}) {
  const Direction=change!==undefined&&change<0?ArrowDown:ArrowUp
  return <Link className="panel metric" to={to} aria-label={label+': '+value}><div>
    <p>{label}</p><strong>{value}</strong>
    <div className="metric-change">{change!==undefined&&<span className={change<0?'decline':undefined}><Direction/> {change>0?'+':''}{change.toLocaleString('ru-KZ',{maximumFractionDigits:1})}%</span>}<small>{detail}</small></div>
  </div><span className={'metric-icon '+color}><Icon/></span></Link>
}

function Progress({label,percent,color}: {label:string;percent:number;color:string}) {
  return <div className="progress"><div>{label}<strong>{percent}%</strong></div><span role="progressbar" aria-label={label} aria-valuenow={percent}><i style={{width:percent+'%',background:color}}/></span></div>
}
const previousMonth = () => monthDate(-1).slice(0,7)
const currentMonth = () => monthDate().slice(0,7)
function revenueFor(payments: Payment[], month:string) {
  return payments.filter(payment=>payment.paidAt?.startsWith(month)).reduce((total,payment)=>total+payment.amount,0)
}
function difference(current:number,previous:number) {
  return previous>0?(current-previous)/previous*100:undefined
}

export function Dashboard({remind,...workspace}: Workspace & {remind:()=>void}) {
  const {data,edit}=workspace
  const activeDeals = data.deals.filter(deal=>!deal.archived)
  const booked = data.units.filter(unit=>unit.status==='В брони').length
  const paid = data.payments.filter(payment=>payment.status===paymentStatuses[1])
  const revenue = revenueFor(paid,currentMonth())
  const revenueChange=difference(revenue,revenueFor(paid,previousMonth()))
  const leads = activeDeals.filter(deal=>deal.created.startsWith(currentMonth())).length
  const leadChange = difference(leads,activeDeals.filter(deal=>deal.created.startsWith(previousMonth())).length)
  const visits = data.visits.filter(visit=>visit.status!==visitStatuses[2])
  const upcoming = visits.filter(visit=>visit.date>=today()).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,5)
  const due = data.payments.filter(payment=>payment.status===paymentStatuses[0])
  const notificationsSent = due.length>0&&due.every(payment=>payment.reminded)
  const project=data.projects[0]
  const projectUnits=data.units.filter(unit=>unit.project===project?.id)
  const sold=projectUnits.filter(unit=>unit.status==='Продана').length
  return <div className="dashboard">
    <div className="metrics">
      <Metric label="Новые заявки" value={leads} change={leadChange} detail={leadChange===undefined?'За месяц':'К прошлому месяцу'} icon={Users} color="blue-icon" to="/leads"/>
      <Metric label="Показы" value={visits.length} detail="Запланировано и проведено" icon={MapPin} color="teal-icon" to="/visits"/>
      <Metric label="Активные брони" value={booked} detail="Квартир в брони" icon={House} color="purple-icon" to="/bookings"/>
      <Metric label="Выручка" value={millions(revenue)} change={revenueChange} detail={revenueChange===undefined?'За месяц':'К прошлому месяцу'} icon={TrendingUp} color="orange-icon" to="/payments"/>
    </div>
    <Suspense fallback={null}><Overview deals={activeDeals}/></Suspense>
    <section className="panel pipeline">
      <PanelHeading title="Сделки по этапам" aside={<Link className="text-button" to="/leads">Доска сделок →</Link>}/>
      <div className="stages">{pipeline.map(({stage,color,limit})=>{
        const rows=activeDeals.filter(deal=>deal.stage===stage)
        return <div key={stage} className="stage">
          <Link to={'/leads?stage='+encodeURIComponent(stage)} className="stage-title">{stage}<span>{rows.length}</span></Link>
          <div className="stage-line" style={{background:color}}/>
          {rows.slice(0,limit).map(deal=>{
            const client=data.clients.find(row=>row.id===deal.client)
            const amount=data.units.find(unit=>unit.status==='В брони'&&unit.deal===deal.id)?.price??deal.budget
            if(!client)return null
            return <article className="lead-card" key={deal.id}>
              <button className="lead-person person-button" onClick={()=>dealEditor(workspace,deal)}><Avatar name={client.name}/><span><strong>{client.name}</strong><small>{named(data.projects,deal.project)}</small></span></button>
              <div className="lead-actions"><b title={amount?tenge(amount):undefined}>{amount?millions(amount):'—'}</b><div>
                <button className="icon-button" aria-label={'Телефон — '+client.name} onClick={()=>edit({title:client.name,info:<p>Телефон: {client.phone}</p>})}><Phone/></button>
                <button className="icon-button" aria-label={'Почта — '+client.name} onClick={()=>edit({title:client.name,info:<p>{client.email?'Электронная почта: '+client.email:'Электронная почта не указана.'}</p>})}><Mail/></button>
              </div></div>
            </article>
          })}
        </div>
      })}</div>
    </section>
    <div className="dashboard-columns">
      <div className="dashboard-stack">
        <section className="panel">
          <PanelHeading title="Ближайшие показы" subtitle="Расписание встреч на объектах" aside={<Calendar className="panel-icon"/>}/>
          <div className="activity-list">{upcoming.length?upcoming.map(visit=>{
            const name=named(data.clients,visit.client)
            return <Link className="activity" key={visit.id} to={'/visits?record='+visit.id}>
              <Avatar name={name} color="pink"/><div className="activity-person"><strong>{name}</strong><small><MapPin/>{named(data.projects,visit.project)}</small></div>
              <div className="activity-date"><strong>{displayDate(visit.date)}</strong><small><Clock/>{visit.time}</small></div><Badge>{visit.status}</Badge>
            </Link>
          }):<p className="empty">Ближайших показов нет</p>}</div>
          <Link to="/visits" className="view-all">Все показы</Link>
        </section>
        <section className="panel">
          <PanelHeading title="Напоминания об оплате" subtitle="Предстоящие и просроченные платежи" aside={<CircleAlert className="panel-icon warning"/>}/>
          <div className="activity-list">{due.length?due.map(payment=>{
            const {name,project,number}=paymentDetails(data,payment)
            const days=daysUntil(payment.date)
            return <Link className={'activity payment '+(days<=2?'urgent':days<=4?'soon':'later')} key={payment.id} to={'/payments?record='+payment.id}>
              <Avatar name={name} color="orange-icon"/><div className="activity-person"><strong>{name}</strong><small>{project} · № {number}</small></div>
              <div className="activity-date"><b>{tenge(payment.amount)}</b><small>До {displayDate(payment.date)}</small></div><Badge tone={days<=2?'red':days<=4?'orange':'blue'}>{days<0?'Просрочен':days===0?'Сегодня':days+' дн.'}</Badge>
            </Link>
          }):<p className="empty">Нет неоплаченных платежей</p>}</div>
          <button className="button reminder" onClick={remind} disabled={!due.length||notificationsSent}>{notificationsSent?'Напоминания отмечены':'Отправить все напоминания'}</button>
        </section>
      </div>
      {project&&<section className="panel project">
        <PanelHeading title="Обзор проекта" aside={<Building2 className="panel-icon"/>}/>
        <div className="project-photo"><img src="/skyline-bedroom.jpg" alt="Демонстрационный интерьер квартиры"/><span>ГЛАВНЫЙ ПРОЕКТ</span></div>
        <h3>{project.name}</h3><p>{project.address}</p>
        <div className="unit-counts"><div><span><House/> Свободно</span><strong>{projectUnits.filter(unit=>unit.status==='Свободна').length}</strong></div><div><span><CircleCheck/> Продано</span><strong>{sold}</strong></div></div>
        <Progress label="Продано квартир" percent={projectUnits.length?Math.round(sold/projectUnits.length*100):0} color="linear-gradient(90deg,var(--hover),var(--violet))"/>
        <Progress label="Готовность строительства" percent={project.progress??0} color="linear-gradient(90deg,var(--primary),var(--lilac))"/>
        <div className="project-total">Всего квартир<strong>{projectUnits.length}</strong></div>
      </section>}
    </div>
    <Suspense fallback={<section className="panel chart" aria-label="Загрузка графика выручки"/>}><Revenue payments={data.payments} paid={paid} change={revenueChange}/></Suspense>
  </div>
}
