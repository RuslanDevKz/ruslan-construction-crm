import { TrendingDown, TrendingUp } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { millions, monthDate, tenge, type Payment } from './data'
import { PanelHeading } from './ui'

const months = new Intl.DateTimeFormat('ru-KZ',{month:'short',timeZone:'UTC'})

export default function Revenue({payments,paid,change}: {payments:Payment[];paid:Payment[];change?:number}) {
  const data = Array.from({length:6},(_,index)=>{
    const date=monthDate(index-5)
    return {
      month:months.format(new Date(date+'T00:00Z')).replace(/\.$/,''),
      actual:paid.filter(payment=>payment.paidAt?.startsWith(date.slice(0,7))).reduce((total,payment)=>total+payment.amount,0),
      target:payments.filter(p=>p.date.startsWith(date.slice(0,7))).reduce((sum,p)=>sum+p.amount,0),
    }
  })
  const highest=Math.max(...data.map(point=>point.actual))
  const target=data[data.length-1].target
  const upper=Math.ceil(Math.max(1,highest,...data.map(p=>p.target))/20_000_000)*20_000_000
  const ticks=[0,upper/4,upper/2,upper*3/4,upper]
  const average=data.reduce((total,point)=>total+point.actual,0)/data.length
  return <section className="panel revenue">
    <PanelHeading title="Динамика выручки" subtitle="Оплаченные поступления за 6 месяцев" aside={change!==undefined&&<span className={'growth'+(change<0?' decline':'')}>{change<0?<TrendingDown/>:<TrendingUp/>}{change>0?'+':''}{change.toLocaleString('ru-KZ',{maximumFractionDigits:1})}% к прошлому месяцу</span>}/>
    <div className="chart" aria-label="Фактическая и плановая выручка по месяцам">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{top:12,right:8,bottom:28,left:9}}>
          <CartesianGrid stroke="var(--soft)" strokeDasharray="4 4"/>
          <XAxis dataKey="month" stroke="var(--muted)" tickMargin={7} tick={{fontSize:'1.0625rem'}}/>
          <YAxis width={84} stroke="var(--muted)" domain={[0,upper]} ticks={ticks} tickFormatter={millions} tick={{fontSize:'1.0625rem'}}/>
          <Tooltip formatter={value=>tenge(Number(value))}/>
          <Legend iconType="circle" iconSize={14}/>
          <Line type="monotone" dataKey="actual" name="Выручка" stroke="var(--primary)" strokeWidth={3} dot={{r:6,fill:'var(--primary)'}} isAnimationActive={false}/>
          <Line type="monotone" dataKey="target" name="План" stroke="var(--lilac)" strokeWidth={2} strokeDasharray="5 5" dot={{r:4.5,fill:'var(--lilac)'}} isAnimationActive={false}/>
        </LineChart>
      </ResponsiveContainer>
    </div>
    <div className="revenue-summary"><div>В среднем за месяц<strong>{millions(average)}</strong></div><div>Максимум<strong>{millions(highest)}</strong></div><div>План на месяц<strong>{millions(target)}</strong></div></div>
  </section>
}
