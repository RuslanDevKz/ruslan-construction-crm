import {useRef, useState} from 'react'
import {DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors} from '@dnd-kit/core'
import {Building2, CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Plus, Search} from 'lucide-react'
import {astanaTime, phoneKey, ruDate, stages, tenge, type Deal, type Stage} from './data'
import {bookingEditor, contractEditor, dealEditor, named, refuseEditor, type Workspace} from './editors'
import {Avatar, Filter, optionsOf} from './ui'

type BoardProps=Workspace & {notify:(message:string)=>void}
type Move=(deal:Deal,stage:Stage)=>void

function moveDeal(w:BoardProps,deal:Deal,stage:Stage){
  if(stage===deal.stage)return
  if(deal.archived || (w.manager && deal.manager!==w.manager))return w.notify('Сделка недоступна')
  if(deal.contract || deal.stage==='Договор подписан'||deal.stage==='Отказ')return w.notify('Эта сделка завершена')
  if(stage==='Отказ')return refuseEditor(w,deal)
  if(stage==='Бронь')return bookingEditor(w,deal)
  if(stage==='Договор подписан'){
    if(!w.data.units.some(u=>u.deal===deal.id&&u.status==='В брони'&&u.until&&u.until>astanaTime()))
      return w.notify('Для договора сначала забронируйте квартиру')
    return contractEditor(w,deal)
  }
  if(deal.stage==='Бронь'){
    if(w.manager)return w.notify('Снять бронь может руководитель или владелец')
    if(stage!=='Подбор')return w.notify('Сначала снимите бронь и верните сделку в подбор')
    return bookingEditor(w,deal,true)
  }
  w.update(data=>({...data,deals:data.deals.map(row=>row.id===deal.id&&row.stage===deal.stage&&!row.archived?
    {...row,stage,history:[...row.history,{at:astanaTime(),note:'Этап изменён: '+stage}]}:row)}),'Этап изменён · '+stage)
}

function CardBody({deal,workspace:w}:{deal:Deal;workspace:Workspace}){
  const {clients,projects,units,employees}=w.data
  const client=clients.find(c=>c.id===deal.client)
  const unit=units.find(u=>u.deal===deal.id)
  const amount=deal.price??unit?.price
  const manager=named(employees,deal.manager)
  return <>
    <span className="board-person"><strong>{client?.name??'—'}</strong><small>{client?.phone||'Телефон не указан'}</small></span>
    <span className="board-object"><Building2 size={15}/>{named(projects,deal.project)}{unit?' · № '+unit.number:''}</span>
    <strong className="board-price">{amount!=null?tenge(amount):deal.budget?'Бюджет '+tenge(deal.budget):'Цена не указана'}</strong>
    <span className="board-meta"><Avatar name={manager}/><span title={manager}>{manager}</span><CalendarDays size={13}/>{ruDate(deal.created)}</span>
  </>
}

function Card({deal,w,move}:{deal:Deal;w:Workspace;move:Move}){
  const closed=deal.stage==='Договор подписан'||deal.stage==='Отказ'
  const {setNodeRef,listeners,isDragging}=useDraggable({id:deal.id,disabled:closed})
  return <article ref={setNodeRef} className={'board-card'+(isDragging?' dragging':'')}>
    <button type="button" className="card-open" {...listeners} onClick={()=>dealEditor(w,deal)}>
      <CardBody deal={deal} workspace={w}/>
    </button>
    {!closed&&<label className="stage-picker" title="Изменить этап">
      <ChevronDown size={17}/>
      <select aria-label={'Изменить этап · '+named(w.data.clients,deal.client)} value={deal.stage} onChange={e=>move(deal,e.target.value as Stage)}>
        {stages.map(s=><option key={s}>{s}</option>)}
      </select>
    </label>}
  </article>
}

function Lane({stage,rows,w,move}:{stage:Stage;rows:Deal[];w:Workspace;move:Move}){
  const {setNodeRef,isOver}=useDroppable({id:stage})
  return <section ref={setNodeRef} data-stage={stage} className={'lane'+(isOver?' over':'')}>
    <h2>{stage}<span>{rows.length}</span></h2>
    {rows.map(d=><Card key={d.id} deal={d} w={w} move={move}/>)}
    {!rows.length&&<div className="lane-empty">{isOver?'Отпустите карточку':'Нет сделок'}</div>}
  </section>
}

export function Kanban(w:BoardProps){
  const [query,search]=useState('')
  const [manager,assign]=useState('')
  const [project,choose]=useState('')
  const [active,drag]=useState<string>()
  const board=useRef<HTMLDivElement>(null)
  const sensors=useSensors(useSensor(MouseSensor,{activationConstraint:{distance:6}}),useSensor(TouchSensor,{activationConstraint:{delay:220,tolerance:7}}))
  const term=query.trim().toLowerCase()
  const digits=phoneKey(term)
  const rows=w.data.deals.filter(d=>{
    if(d.archived||(manager&&d.manager!==manager)||(project&&d.project!==project))return false
    if(!term)return true
    const c=w.data.clients.find(row=>row.id===d.client)
    const unit=w.data.units.find(u=>u.deal===d.id)
    return [c?.name,named(w.data.projects,d.project),unit?.number,d.contract].some(s=>s?.toLowerCase().includes(term))||
      (!!digits&&!!c&&phoneKey(c.phone).includes(digits))
  })
  const moving=rows.find(d=>d.id===active)
  const move:Move=(d,s)=>moveDeal(w,d,s)
  const scroll=(dir:number)=>board.current?.scrollBy({left:dir*((board.current.firstElementChild?.clientWidth??280)+14),behavior:'smooth'})
  return <div className="kanban">
    <div className="toolbar board-tools">
      <label className="search"><Search size={17}/><input type="search" placeholder="Имя, телефон, квартира" aria-label="Поиск сделок" value={query} onChange={e=>search(e.target.value)}/></label>
      {!w.manager&&<Filter label="Все менеджеры" options={optionsOf(w.data.employees)} value={manager} onChange={assign}/>}
      <Filter label="Все ЖК" options={optionsOf(w.data.projects)} value={project} onChange={choose}/>
      <button className="button primary" onClick={()=>dealEditor(w)}><Plus size={17}/>Новая заявка</button>
    </div>
    <div className="board-caption"><strong>Сделок · {rows.length}</strong><small>Удерживайте карточку для переноса</small>
      <button className="icon-button" aria-label="Назад по доске" onClick={()=>scroll(-1)}><ChevronLeft/></button>
      <button className="icon-button" aria-label="Вперёд по доске" onClick={()=>scroll(1)}><ChevronRight/></button>
    </div>
    <DndContext sensors={sensors} collisionDetection={pointerWithin}
      onDragStart={({active})=>drag(String(active.id))} onDragCancel={()=>drag(undefined)}
      onDragEnd={({active,over})=>{
        drag(undefined)
        const deal=rows.find(d=>d.id===active.id)
        const stage=stages.find(s=>s===over?.id)
        if(deal&&stage)move(deal,stage)
      }}>
      <div className="board" ref={board} aria-label="Доска сделок" tabIndex={0}>
        {stages.map(stage=><Lane key={stage} stage={stage} rows={rows.filter(d=>d.stage===stage)} w={w} move={move}/>)}
      </div>
      <DragOverlay dropAnimation={null}>{moving&&<div className="board-card floating"><div className="card-open"><CardBody deal={moving} workspace={w}/></div></div>}</DragOverlay>
    </DndContext>
  </div>
}
