import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'
import {stages,today,type Deal} from './data'

const shades=['#D7C6FF','var(--lilac)','#A076FF','var(--violet)','var(--primary)','var(--hover)']
export default function Overview({deals}:{deals:Deal[]}){
  const [period,setPeriod]=useState(30)
  const counts=stages.map(stage=>deals.filter(d=>d.stage===stage).length)
  const max=Math.max(1,...counts)
  const totals=new Map<string,number>()
  for(const deal of deals){
    const day=deal.created.slice(0,10)
    totals.set(day,(totals.get(day)??0)+1)
  }
  const end=Date.parse(today())
  const data=Array.from({length:period},(_,i)=>{
    const date=new Date(end-(period-i-1)*86400000).toISOString().slice(0,10)
    return {day:date.slice(8)+'.'+date.slice(5,7),count:totals.get(date)??0}
  })
  return <div className="overview">
    <section className="panel funnel">
      <h2>Воронка продаж</h2>
      {stages.map((stage,index)=><Link key={stage} to={'/leads?stage='+encodeURIComponent(stage)}>
        {stage}<span><i style={{width:counts[index]/max*100+'%',background:shades[index]}}/>{counts[index]}</span>
      </Link>)}
    </section>
    <section className="panel trend">
      <div><h2>Динамика заявок</h2>
        <select aria-label="Период графика" value={period} onChange={e=>setPeriod(Number(e.target.value))}>
          {[7,30,90].map(n=><option key={n} value={n}>{n} дней</option>)}
        </select>
      </div>
      <ResponsiveContainer width="100%" height={190} minWidth={0}>
        <AreaChart data={data} margin={{top:12,right:18,bottom:0,left:0}}>
          <defs><linearGradient id="lead-fill" x2="0" y2="1">
            <stop stopColor="var(--violet)" stopOpacity=".36"/><stop offset="1" stopColor="var(--soft)" stopOpacity=".12"/>
          </linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--soft)"/>
          <XAxis dataKey="day" stroke="var(--muted)" tickLine={false} axisLine={false} tickMargin={9} minTickGap={18} fontSize={11}/>
          <YAxis width={25} allowDecimals={false} domain={[0,'auto']} stroke="var(--muted)" tickLine={false} axisLine={false} fontSize={11}/>
          <Tooltip contentStyle={{borderRadius:10,borderColor:'var(--soft)'}}/>
          <Area name="Заявки" dataKey="count" type="monotone" stroke="var(--primary)" strokeWidth={2.5} fill="url(#lead-fill)" isAnimationActive={false}/>
        </AreaChart>
      </ResponsiveContainer>
    </section>
  </div>
}
