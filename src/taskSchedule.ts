import type {Task} from './data'

export const lanes = ['Просроченные','Сегодня','Завтра','Послезавтра','Ближайшие 7 дней','Позже','Без срока','Выполненные','Отменённые'] as const
export type TaskLane = typeof lanes[number]

// Both arguments are local calendar values in Astana, independent of browser timezone.
export function taskLane(task:Task,now:string):TaskLane {
  if(task.status==='Выполнена')return 'Выполненные'
  if(task.status==='Отменена')return 'Отменённые'
  if(!task.due)return 'Без срока'
  if(task.due<=now)return 'Просроченные'
  const days=(Date.parse(task.due.slice(0,10))-Date.parse(now.slice(0,10)))/86400000
  if(days===0)return 'Сегодня'
  if(days===1)return 'Завтра'
  if(days===2)return 'Послезавтра'
  return days<=7?'Ближайшие 7 дней':'Позже'
}

export function moveWindow(target:TaskLane,now:string){
  const day=(offset:number)=>new Date(Date.parse(now.slice(0,10))+offset*86400000).toISOString().slice(0,10)
  switch(target){
    case 'Сегодня':return {date:day(0)}
    case 'Завтра':return {date:day(1)}
    case 'Послезавтра':return {date:day(2)}
    case 'Ближайшие 7 дней':return {min:day(3)+'T00:00',max:day(7)+'T23:59'}
    case 'Позже':return {min:day(8)+'T00:00'}
  }
}
