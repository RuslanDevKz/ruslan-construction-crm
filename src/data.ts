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
export type Project = { id: string; name: string; address: string }
export type Client = { id: string; name: string; phone: string; email: string; manager: string; contact: string }
export type Deal = { id: string; client: string; project: string; manager: string; source: string; stage: Stage; budget: number; rooms: number; method: string; created: string; history: { at: string; note: string }[]; archived?: boolean; reason?: string; refusedAt?: string; contract?: string; signed?: string; price?: number; bookings?: string[] }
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
export const phoneKey = (value: string) => value.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7')
export function formatPhone(value:string) {
  const digits=phoneKey(value)
  return '+7 '+digits.slice(1,4)+' '+digits.slice(4,7)+' '+digits.slice(7,9)+' '+digits.slice(9)
}
export const daysUntil = (value:string) => Math.round((Date.parse(value)-Date.parse(today()))/86400000)
export function monthDate(offset=0, day=1) {
  const date=new Date(today()+'T00:00Z')
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth()+offset)
  date.setUTCDate(day)
  return date.toISOString().slice(0,10)
}
function dateOffset(days:number) {
  return new Date(Date.parse(today()+'T00:00Z')+days*86400000).toISOString().slice(0,10)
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

const demoDate = today()
const names = ['Дана Касымова','Нурлан Омаров','Асем Ибрагимова','Тимур Алиев','Жанель Сагинова','Ержан Сейтов','Аружан Тлеубаева','Аскар Аманов','Мадина Серикова','Алексей Волков','Сауле Бекова','Арман Ермеков','Айгерим Мустафина','Дархан Абишев','Меруерт Абдрахманова','Алихан Нурпеисов','Гульназ Байжанова','Руслан Кенжебаев','Жандос Токтаров']
const assignedStages: Stage[] = [stages[0],stages[1],stages[2],stages[3],stages[4],stages[5],stages[0],stages[1],stages[2],stages[3],stages[4],stages[5],stages[0],stages[2]]
const unitPrice = (index:number) => 28_500_000 + index%3*13_800_000 + index*380_000
const projectId = (index:number) => 'p'+(index%3+1)
const managerId = (index:number) => index%2?'e2':'e1'
const sold = [4,10,14,15,16,17,18]
const deals = names.map((_,index):Deal=>{
  const stage=assignedStages[index]??'Договор подписан'
  const created=index>=14?monthDate(index-19,5):index===5||index===11?monthDate(-1,10):demoDate
  return {
    id:'d'+index,client:'c'+index,project:projectId(index),manager:managerId(index),source:sources[index%4],stage,
    budget:unitPrice(index)+2_000_000,rooms:index%3+1,method:index%2?'Полная оплата':'Ипотека',created,
    history:[{at:created,note:'Заявка создана'}],
    ...(stage==='Бронь'?{bookings:[created]}:{}),
    ...(stage==='Договор подписан'?{contract:'АСТ-'+(100+index),signed:created,price:unitPrice(index)}:{}),
    ...(stage==='Отказ'?{reason:'Покупка отложена',refusedAt:created}:{}),
  }
})
export const initialData: Data = {
  employees: [
    {id:'e1',name:'Айдана Садыкова',email:'aidana@example.com',role:roles[0],access:'Активен'},
    {id:'e2',name:'Марат Исаев',email:'marat@example.com',role:roles[0],access:'Активен'},
    {id:'e3',name:'Алия Муратова',email:'aliya@example.com',role:roles[1],access:'Активен'},
    {id:'e4',name:'Данияр Ахметов',email:'daniyar@example.com',role:roles[2],access:'Активен'},
  ],
  projects: [
    {id:'p1',name:'Северный парк',address:'Астана, район Есиль, ул. Керей и Жанибек хандар, 28'},
    {id:'p2',name:'Сарыарка Резиденс',address:'Астана, район Сарыарка, пр. Богенбай батыра, 41'},
    {id:'p3',name:'Алтын Орда',address:'Астана, район Нура, ул. Сыганак, 19'},
  ],
  clients: names.map((name,index)=>({
    id:'c'+index,name,phone:formatPhone('770000000'+String(index+1).padStart(2,'0')),
    email:'',manager:managerId(index),contact:deals[index].created,
  })),
  deals,
  units: Array.from({length:30},(_,index):Unit=>{
    const booked=index===3||index===9
    return {
      id:'u'+index,project:projectId(index),block:String(index%2+1),number:String(82+index),floor:2+index%16,rooms:index%3+1,
      area: [38,57,77][index%3]+index*.5,price:unitPrice(index),
      status:booked?'В брони':sold.includes(index)?'Продана':'Свободна',
      ...(booked?{deal:'d'+index,until:dateOffset(index===3?1:3)+'T18:00'}:sold.includes(index)?{deal:'d'+index}:{}),
    }
  }),
  tasks: [
    {id:'t1',title:'Перезвонить Дане',deal:'d0',manager:'e1',due:dateOffset(-1)+'T15:00',status:'Открыта'},
    {id:'t2',title:'Отправить планировки',deal:'d1',manager:'e2',due:demoDate+'T11:30',status:'Открыта'},
    {id:'t3',title:'Уточнить условия ипотеки',deal:'d2',manager:'e1',due:dateOffset(2)+'T14:00',status:'Открыта'},
    {id:'t4',title:'Подтвердить встречу',deal:'d3',manager:'e2',due:dateOffset(-3)+'T10:00',status:'Выполнена'},
  ],
  visits: [1,7,2,8,13].map((index,i)=>({
    id:'v'+i,client:'c'+index,project:projectId(index),date:dateOffset(1+Math.floor(i/2)),
    time:['10:30','14:00','11:00','15:30','09:00'][i],status:visitStatuses[i===2||i===4?1:0],
  })),
  payments: [
    ...[[4,4,3_000_000],[10,2,2_500_000],[4,7,4_000_000],[10,1,3_500_000]].map(([index,days,amount],i):Payment=>({
      id:'pay'+i,unit:'u'+index,amount,date:dateOffset(days),status:paymentStatuses[0],
    })),
    ...sold.map((index):Payment=>{
      const date=deals[index].signed??demoDate
      return {id:'paid'+index,unit:'u'+index,amount:unitPrice(index)-(index===4?7_000_000:index===10?6_000_000:0),date,paidAt:date,status:paymentStatuses[1]}
    }),
  ],
}
export function expireBookings(data: Data, now = astanaTime()): Data {
  const expired = data.units.filter(unit => unit.status === 'В брони' && unit.until && unit.until <= now)
  if (!expired.length) return data
  return {
    ...data,
    units: data.units.map(unit => expired.includes(unit) ? {...unit,status:'Свободна',deal:undefined,until:undefined} : unit),
    deals: data.deals.map(deal => deal.stage === 'Бронь' && expired.some(unit=>unit.deal===deal.id)
      ? {...deal,stage:'Подбор',history:[...deal.history,{at:now,note:'Срок брони истёк'}]} : deal),
  }
}
