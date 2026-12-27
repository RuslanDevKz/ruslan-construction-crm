import { useEffect, useRef, useState } from 'react'
import { expireBookings, type Employee, type Data } from './data'

export const demoMode=/^\/demo(?:\/|$)/.test(window.location.pathname)
const endpoint=demoMode?'/api/demo':'/api/crm'
const initialData:Data={clients:[],employees:[],projects:[],deals:[],units:[],visits:[],tasks:[],payments:[]}
export type Inquiry = {
  requestId:string;name:string;phone:string;source:string;project:string;manager:string
  budget:number;rooms:number;method:string;note:string
}
export function useCrm(notify:(message:string)=>void) {
  const [user,setUser]=useState<Employee>()
  const [auth,setAuth]=useState<'login'|'setup'>()
  const pending=useRef(0)
  const [data,setData] = useState(initialData)
  const [status,setStatus] = useState('Загрузка CRM…')
  const current = useRef(initialData)
  const version = useRef<number|string>(0)
  const queue = useRef(Promise.resolve())
  const generation=useRef(0)
  const failed = useRef(false)

  function save(next:Data,message?:string,reset?:{id:string;password:string}) {
    if (failed.current) return
    const previous=current.current
    const epoch=generation.current
    pending.current++
    current.current = next
    setData(next)
    queue.current = queue.current.then(async()=>{
      if (failed.current||epoch!==generation.current) return
      const response = await fetch(endpoint,{
        method:'PUT',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:version.current,data:next,reset:demoMode?undefined:reset})
      })
      if(response.status===401){failed.current=true;setAuth('login');return}
      if(response.status===409)throw new Error('conflict')
      if (!response.ok) throw new Error()
      version.current=(await response.json()).version
      if (message) notify(message)
    }).catch(error=>{
      // Later optimistic edits depend on this snapshot and must not replay it.
      generation.current++
      current.current=previous
      setData(previous)
      notify(error.message==='conflict'?'Версия изменилась или номер занят. Обновите страницу.':'Сохранение не подтверждено. Несохранённые изменения отменены.')
    }).finally(()=>{pending.current--})
  }

  useEffect(()=>{
    const controller=new AbortController()
    let userRole=''
    let refreshing=false
    const idle=()=>!pending.current&&!failed.current&&!document.hidden&&!document.querySelector('dialog[open]')
    async function refresh(){
      if(refreshing||!version.current||!idle())return
      refreshing=true
      const start=version.current
      try{
        const response=await fetch(endpoint,{signal:controller.signal})
        if(response.status===401){setAuth('login');return}
        if(!response.ok)return
        const doc=await response.json()
        if(controller.signal.aborted||!idle()||version.current!==start)return
        if(doc.user.id!==currentUser||doc.user.role!==userRole){location.reload();return}
        if(demoMode?doc.version===start:doc.version<=start)return
        version.current=doc.version
        current.current=doc.data
        setData(doc.data)
        setUser(doc.user)
      }catch{/* A transient network failure is retried on focus or the next tick. */}
      finally{refreshing=false}
    }
    let currentUser=''
    async function load(){
      try {
        const response=await fetch(endpoint,{signal:controller.signal})
        if(response.status===401){setAuth((await response.json()).setup?'setup':'login');return}
        if (!response.ok) throw new Error()
        const doc=await response.json()
        if (controller.signal.aborted) return
        currentUser=doc.user.id
        userRole=doc.user.role
        setUser(doc.user)
        current.current=doc.data
        version.current=doc.version
        setData(doc.data)
        setStatus('')
        checkBookings()
      } catch {
        if (!controller.signal.aborted) setStatus('Не удалось загрузить CRM.')
      }
    }
    function checkBookings(){
      if (pending.current || (!version.current&&!demoMode) || failed.current || !current.current.employees.length) return
      const next=expireBookings(current.current,undefined,userRole==='Менеджер')
      if (next===current.current) return
      // A clock tick must not turn a read-only preview into a private session.
      if (demoMode) {current.current=next;setData(next)}
      else save(next)
    }
    function warn(e:BeforeUnloadEvent){if(pending.current){e.preventDefault();e.returnValue=true}}
    window.addEventListener('beforeunload',warn)
    const sync=setInterval(refresh,45000)
    window.addEventListener('focus',refresh)
    void load()
    const timer=setInterval(checkBookings,1000)
    return ()=>{clearInterval(sync);window.removeEventListener('focus',refresh);window.removeEventListener('beforeunload',warn);controller.abort();clearInterval(timer)}
  },[])

  function update(change:(data:Data)=>Data,message?:string,reset?:{id:string;password:string}){
    save(change(current.current),message,reset)
  }
  async function createLead(input:Inquiry){
    pending.current++
    try{
      await queue.current
      if(failed.current)return 'Обновите страницу перед отправкой.'
      const response=await fetch(endpoint,{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(25000),
        body:JSON.stringify({action:'createLead',...input,version:demoMode?version.current:undefined})
      })
      if(response.status===401){setAuth('login');return 'Войдите снова.'}
      if(response.status===403)return 'Нет прав на регистрацию этой заявки.'
      if(response.status===400)return 'Проверьте телефон, ЖК и ответственного менеджера.'
      if(demoMode&&response.status===409)return 'Демоверсия обновилась. Обновите страницу и повторите ввод.'
      if(response.status===413)return 'Достигнут лимит данных демоверсии.'
      if(!response.ok)throw new Error()
      const doc=await response.json()
      if(!user||doc.user.id!==user.id||doc.user.role!==user.role){location.reload();return}
      current.current=doc.data
      version.current=doc.version
      setUser(doc.user)
      setData(doc.data)
      notify('Заявка сохранена на этапе «Новая заявка»')
    }catch{
      return 'Сохранение не подтверждено. Повторите отправку в этом окне.'
    }finally{pending.current--}
  }
  async function logout(){
    await queue.current
    const response=await fetch(demoMode?endpoint:'/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})})
    if(response.ok)location.replace('/login')
  }
  function removeClient(id:string){
    if(demoMode){
      const data=current.current
      if([...data.deals,...data.visits].some(row=>row.client===id)){
        notify('У клиента есть сделки или показы. Удаление невозможно.')
        return
      }
      save({...data,clients:data.clients.filter(c=>c.id!==id)},'Клиент удалён')
      return
    }
    const epoch=generation.current
    pending.current++
    queue.current=queue.current.then(async()=>{
      if(failed.current||epoch!==generation.current)return
      const response=await fetch('/api/clients/'+encodeURIComponent(id),{method:'DELETE',headers:{'If-Match':String(version.current)}})
      if(response.status===409){notify('У клиента есть сделки или показы. Удаление невозможно.');return}
      if(!response.ok)throw new Error()
      version.current=Number(version.current)+1
      current.current={...current.current,clients:current.current.clients.filter(c=>c.id!==id)}
      setData(current.current)
      notify('Клиент удалён')
    }).catch(()=>{failed.current=true;setStatus('Обновите страницу для проверки удаления.')}).finally(()=>{pending.current--})
  }
  return {data,status,update,createLead,user,auth,logout,removeClient}
}
