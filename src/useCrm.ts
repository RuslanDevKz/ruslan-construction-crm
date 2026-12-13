import { useEffect, useRef, useState } from 'react'
import { expireBookings, initialData, type Data } from './data'

export function useCrm(notify:(message:string)=>void) {
  const [data,setData] = useState(initialData)
  const [status,setStatus] = useState('Загрузка CRM…')
  const current = useRef(initialData)
  const version = useRef(0)
  const queue = useRef(Promise.resolve())
  const failed = useRef(false)

  function save(next:Data,message?:string) {
    if (failed.current) return
    current.current = next
    setData(next)
    queue.current = queue.current.then(async()=>{
      if (failed.current) return
      const response = await fetch('/api/crm',{
        method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:version.current,data:next})
      })
      if (response.status===409) {
        failed.current=true
        setStatus('Данные изменились в другой вкладке. Последние правки не сохранены.')
        return
      }
      if (!response.ok) throw new Error()
      version.current=(await response.json()).version
      if (message) notify(message)
    }).catch(()=>{
      failed.current=true
      setStatus('Не удалось подтвердить сохранение изменений.')
    })
  }

  useEffect(()=>{
    const controller=new AbortController()
    async function load(){
      try {
        const response=await fetch('/api/crm',{signal:controller.signal})
        if (!response.ok) throw new Error()
        const doc=await response.json()
        if (controller.signal.aborted) return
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
      if (!version.current || failed.current) return
      const next=expireBookings(current.current)
      if (next!==current.current) save(next)
    }
    void load()
    const timer=setInterval(checkBookings,1000)
    return ()=>{controller.abort();clearInterval(timer)}
  },[])

  function update(change:(data:Data)=>Data,message?:string){
    save(change(current.current),message)
  }
  return {data,status,update}
}
