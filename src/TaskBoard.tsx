import {useEffect,useRef,useState} from 'react'
import {DndContext,DragOverlay,MouseSensor,TouchSensor,pointerWithin,useDraggable,useDroppable,useSensor,useSensors} from '@dnd-kit/core'
import {Building2,Check,ChevronLeft,ChevronRight,Clock3,UserRound} from 'lucide-react'
import {astanaTime,ruDate,type Task} from './data'
import {named,taskEditor,type Workspace} from './editors'
import {Avatar,value} from './ui'
import {lanes,moveWindow,taskLane,type TaskLane} from './taskSchedule'
import './taskBoard.css'

export function useTaskClock(){
  const [now,setNow]=useState(astanaTime)
  useEffect(()=>{
    let timer:number
    function refresh(){
      window.clearTimeout(timer)
      setNow(astanaTime())
      timer=window.setTimeout(refresh,60000-Date.now()%60000)
    }
    refresh()
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('focus',refresh)
    return ()=>{
      window.clearTimeout(timer)
      window.removeEventListener('focus',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[])
  return now
}

type Props={workspace:Workspace;rows:Task[];now:string;notify:(text:string)=>void}

export function completeTask(w:Workspace,task:Task){
  if(task.status!=='Открыта'||(w.manager&&task.manager!==w.manager))return
  w.update(current=>({...current,tasks:current.tasks.map(row=>
    row.id===task.id&&row.status==='Открыта'?{...row,status:'Выполнена'}:row
  )}),'Задача выполнена')
}

function moveTask({workspace:w,notify}:Props,task:Task,target:TaskLane){
  const now=astanaTime()
  if(taskLane(task,now)===target||task.status==='Отменена')return
  if(w.manager&&w.manager!==task.manager)return
  if(target==='Выполненные')return completeTask(w,task)
  const range=moveWindow(target,now)
  if(!range)return
  const link=w.dealForTask(task)
  if(!link||link.deal.archived)return notify('Перенос недоступен для архивной или недоступной сделки')
  function schedule(due:string){
    const message=due<=astanaTime()?'Время уже прошло. Задача перенесена в просроченные.':'Срок задачи изменён'
    w.update(current=>({...current,tasks:current.tasks.map(row=>
      row.id===task.id?{...row,due,status:'Открыта'}:row
    )}),message)
  }
  const time=task.due?.slice(11,16)
  if(range.date&&time)return schedule(range.date+'T'+time)
  const min=range.min??range.date+'T00:00'
  const max=range.max??(range.date?range.date+'T23:59':undefined)
  w.edit({
    title:'Перенести задачу',submit:'Перенести',
    info:<p className="record-note">{task.title} · {target}</p>,
    fields:[{name:'due',label:'Дата и время по Астане',type:'datetime-local',min,max,
      value:min.slice(0,10)+'T'+(time||'10:00')}],
    save:form=>{
      const due=value(form,'due')
      if(!due||taskLane({...task,due,status:'Открыта'},astanaTime())!==target)
        return 'Выберите срок в пределах колонки «'+target+'».'
      schedule(due)
    }
  })
}

type CardProps={task:Task;workspace:Workspace;lane:TaskLane}

function Details({task,workspace:w,lane}:CardProps){
  const linked=w.dealForTask(task)
  const project=named(w.data.projects,linked?.deal.project)
  const manager=named(w.data.employees,task.manager)
  return <>
    <strong>{task.title}</strong>
    <span><UserRound/>{linked?.clientName??'—'}</span>
    <span><Building2/>{project==='—'&&linked?'Сделка · '+linked.deal.stage:project}</span>
    <span className="task-time"><Clock3/>{task.due?ruDate(task.due):'Без срока'}</span>
    <span className="task-bottom"><Avatar name={manager}/><span title={manager}>{manager}</span>
      <small>{lane==='Просроченные'?'Просрочена':task.status}</small>
    </span>
  </>
}

function TaskCard(props:CardProps){
  const {task,workspace:w}=props
  const disabled=task.status==='Отменена'
  const {setNodeRef,listeners,isDragging}=useDraggable({id:task.id,disabled})
  return <article ref={setNodeRef} className={'board-card task-card'+(isDragging?' dragging':'')}>
    <button type="button" className="card-open" {...listeners} onClick={()=>taskEditor(w,task)}>
      <Details {...props}/>
    </button>
    {task.status==='Открыта'&&<button className="task-check" aria-label={'Выполнить задачу «'+task.title+'»'} title="Выполнить задачу" onClick={()=>completeTask(w,task)}><Check size={17}/></button>}
  </article>
}

function Column({lane,tasks,workspace}:{lane:TaskLane;tasks:Task[];workspace:Workspace}){
  const disabled=lane==='Просроченные'||lane==='Без срока'||lane==='Отменённые'
  const {setNodeRef,isOver}=useDroppable({id:lane,disabled})
  return <section ref={setNodeRef} data-period={lane} className={'lane'+(isOver?' over':'')}>
    <h2>{lane}<span>{tasks.length}</span></h2>
    {tasks.map(task=><TaskCard key={task.id} task={task} workspace={workspace} lane={lane}/>)}
    {!tasks.length&&<div className="lane-empty">{isOver?'Отпустите задачу':'Нет задач'}</div>}
  </section>
}

export function TaskBoard(props:Props){
  const {rows,workspace,now}=props
  const [active,setActive]=useState<string>()
  const board=useRef<HTMLDivElement>(null)
  const sensors=useSensors(useSensor(MouseSensor,{activationConstraint:{distance:6}}),
    useSensor(TouchSensor,{activationConstraint:{delay:220,tolerance:7}}))
  const groups=new Map(lanes.map(lane=>[lane,[] as Task[]]))
  for(const task of rows)groups.get(taskLane(task,now))!.push(task)
  const moving=rows.find(row=>row.id===active)
  const scroll=(dir:number)=>board.current?.scrollBy({left:dir*((board.current.firstElementChild?.clientWidth??280)+14),behavior:'smooth'})
  return <>
    <div className="board-caption"><strong>Задач · {rows.length}</strong><small>Астана · {ruDate(now)}</small>
      <button className="icon-button" aria-label="Назад по доске" onClick={()=>scroll(-1)}><ChevronLeft/></button>
      <button className="icon-button" aria-label="Вперёд по доске" onClick={()=>scroll(1)}><ChevronRight/></button>
    </div>
    <DndContext sensors={sensors} collisionDetection={pointerWithin}
      onDragStart={({active})=>setActive(String(active.id))} onDragCancel={()=>setActive(undefined)}
      onDragEnd={({active,over})=>{
        setActive(undefined)
        const task=rows.find(row=>row.id===active.id)
        const target=lanes.find(lane=>lane===over?.id)
        if(task&&target)moveTask(props,task,target)
      }}>
      <div className="board task-board" aria-label="Доска задач" tabIndex={0} ref={board}>
        {Array.from(groups,([lane,tasks])=>
          !tasks.length&&(lane==='Без срока'||lane==='Отменённые')?null:
          <Column key={lane} lane={lane} tasks={tasks} workspace={workspace}/>)}
      </div>
      <DragOverlay dropAnimation={null}>{moving&&<div className="board-card task-card floating" data-period={taskLane(moving,now)}>
        <div className="card-open"><Details task={moving} workspace={workspace} lane={taskLane(moving,now)}/></div>
      </div>}</DragOverlay>
    </DndContext>
  </>
}
