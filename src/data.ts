export const company = 'Ruslan Construction'
export const crmName = company + ' CRM'
export const stages = ['Новая заявка', 'Связались', 'Подбор', 'Бронь', 'Договор подписан', 'Отказ'] as const
export const sources = ['Телефон', 'Ватсап', 'Сайт', 'Офис']
export const roles = ['Менеджер', 'Руководитель', 'Администратор']
export const unitStatuses = ['Свободна', 'В брони', 'Продана']
export const visitStatuses = ['Подтверждён', 'Ожидает подтверждения', 'Отменён'] as const
export const paymentStatuses = ['Ожидает оплаты', 'Оплачен'] as const
export type Stage = typeof stages[number]
export type Employee = { id: string; name: string; email: string; role: string; access: string }
export type Project = { id: string; name: string; address: string; progress?:number }
export type Client = { id: string; name: string; phone: string; email: string; manager: string; contact: string }
export type Deal = { repeat?:boolean; createdAt?:string; contactPhone?:string; contactName?:string; id: string; client: string; project: string; manager: string; source: string; stage: Stage; budget: number; rooms: number; method: string; created: string; history: { at: string; note: string; comment?: boolean }[]; archived?: boolean; reason?: string; refusedAt?: string; contract?: string; signed?: string; price?: number; bookings?: string[] }
export type Unit = { id: string; project: string; block: string; number: string; floor: number; rooms: number; area: number; price: number; status: string; deal?: string; until?: string }
export type Task = { id: string; title: string; deal: string; manager: string; due: string; status: string }
export type Visit = { id: string; client: string; project: string; date: string; time: string; status: typeof visitStatuses[number] }
export type Payment = { id: string; unit: string; amount: number; date: string; status: typeof paymentStatuses[number]; paidAt?: string; reminded?: boolean }
export type Data = { clients: Client[]; deals: Deal[]; units: Unit[]; tasks: Task[]; employees: Employee[]; projects: Project[]; visits: Visit[]; payments: Payment[] }
export const uid = () => crypto.randomUUID()
export const astanaTime = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16)
export const today = () => astanaTime().slice(0, 10)
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
export const tenge = (value: number) => value.toLocaleString('ru-KZ') + ' ₸'
export const millions = (value: number) => (value/1_000_000).toLocaleString('ru-KZ',{maximumFractionDigits:1}) + ' млн ₸'
const dateFormat = new Intl.DateTimeFormat('ru-KZ',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
export const displayDate = (value:string) => dateFormat.format(new Date(value+'T00:00Z'))
export const ruDate = (value?: string) => value ? displayDate(value.slice(0,10))+(value.length>10?' · '+value.slice(11,16):'') : '—'
export {phoneKey,formatPhone} from '../server/phone.mjs'
export const receivedDate=(deal:Deal)=>deal.createdAt&&Number.isFinite(Date.parse(deal.createdAt))
  ?ruDate(new Date(Date.parse(deal.createdAt)+5*3600000).toISOString().slice(0,16))
  :ruDate(deal.created)
export const daysUntil = (value:string) => Math.round((Date.parse(value)-Date.parse(today()))/86400000)
export function monthDate(offset=0, day=1) {
  const date=new Date(today()+'T00:00Z')
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth()+offset)
  date.setUTCDate(day)
  return date.toISOString().slice(0,10)
}
export function paymentDetails(data:Data,payment:Payment) {
  const unit=data.units.find(row=>row.id===payment.unit)
  const deal=data.deals.find(row=>row.id===unit?.deal)
  return {
    name:data.clients.find(row=>row.id===deal?.client)?.name??'—',
    project:data.projects.find(row=>row.id===unit?.project)?.name??'—',
    number:unit?.number??'—',
  }
}

export function expireBookings(data: Data, now = astanaTime(), ownOnly=false): Data {
  const expired = data.units.filter(unit => unit.status === 'В брони' && unit.until && unit.until <= now && (!ownOnly||data.deals.some(d=>d.id===unit.deal)))
  if (!expired.length) return data
  return {
    ...data,
    units: data.units.map(unit => expired.includes(unit) ? {...unit,status:'Свободна',deal:undefined,until:undefined} : unit),
    deals: data.deals.map(deal => deal.stage === 'Бронь' && expired.some(unit=>unit.deal===deal.id)
      ? {...deal,stage:'Подбор',history:[...deal.history,{at:now,note:'Срок брони истёк'}]} : deal),
  }
}
