import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, X } from 'lucide-react'
import { initials } from './data'

export function Avatar({name, color = ''}: {name: string; color?: string}) {
  return <span className={'avatar '+color} aria-hidden="true">{initials(name)}</span>
}

export function Badge({children, tone}: {children: string; tone?: string}) {
  const green = ['Подтверждён','Оплачен','Свободна','Договор подписан','Выполнена','Активен']
  const red = ['Отменён','Отказ','Отменена','Отключён','Просрочена']
  const yellow = ['Ожидает подтверждения','Ожидает оплаты','В брони','Бронь']
  const statusTone = green.includes(children) ? 'green' : red.includes(children) ? 'red' : yellow.includes(children) ? 'yellow' : 'blue'
  return <span data-stage={children} className={'badge '+(tone ?? statusTone)}>{children}</span>
}

export function PanelHeading({title, subtitle, aside}: {title: string; subtitle?: string; aside?: ReactNode}) {
  return <div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{aside}</div>
}

export type Option = string | {value: string; label: string}
export function optionsOf<T extends {id: string; name: string}>(rows: T[]): Option[] {
  return rows.map(({id,name})=>({value:id,label:name}))
}
export function Options({options}: {options: readonly Option[]}) {
  return <>{options.map(option => typeof option==='string' ? <option key={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}</>
}

export type Field = {name: string; label: string; type?: string; value?: string | number; options?: readonly Option[]; optional?: boolean; min?: number | string; max?: number | string; step?: string; readOnly?: boolean; placeholder?: string}
export type Editor = {title: string; fields?: Field[]; info?: ReactNode; actions?: ReactNode; submit?: string; save?: (values: FormData) => string | void | Promise<string | void>}
export function Modal({editor, close}: {editor: Editor; close: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error,setError] = useState('')
  useEffect(()=>{
    const element = dialog.current
    element?.showModal()
    return ()=>element?.close()
  },[])
  const [busy,setBusy]=useState(false)
  const submitting=useRef(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(submitting.current)return
    const result=editor.save?.(new FormData(event.currentTarget))
    let message
    if(result instanceof Promise){
      submitting.current=true
      setBusy(true)
      try{message=await result}
      finally{submitting.current=false;setBusy(false)}
    }else message=result
    if (message) setError(message)
    else close()
  }
  return <dialog ref={dialog} onCancel={event=>busy?event.preventDefault():close()} onClick={event=>{if(!busy&&event.target===event.currentTarget)close()}}>
    <section className="dialog-inner">
      <div className="dialog-head"><h2>{editor.title}</h2><button className="icon-button" disabled={busy} onClick={close} aria-label="Закрыть"><X/></button></div>
      {editor.info}
      {editor.actions && <div className="dialog-actions">{editor.actions}</div>}
      {editor.save && <form onSubmit={submit}>
        <div className="form-grid">{editor.fields?.map(field=><label key={field.name}>{field.label}
          {field.options ? <select aria-label={field.label} name={field.name} defaultValue={field.value ?? ''} required={!field.optional} disabled={busy}>
            <option value="">{field.placeholder ?? 'Выберите'}</option><Options options={field.options}/>
          </select> : field.type==='textarea' ? <textarea aria-label={field.label} name={field.name} defaultValue={field.value} disabled={busy} required={!field.optional}/> : <input aria-label={field.label} name={field.name} type={field.type ?? 'text'} defaultValue={field.value} required={!field.optional} min={field.min} max={field.max} step={field.step} disabled={busy} readOnly={field.readOnly} placeholder={field.placeholder}/>}
        </label>)}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button type="button" className="button secondary" disabled={busy} onClick={close}>Отмена</button><button className="button primary" disabled={busy}>{busy?'Сохранение…':editor.submit ?? 'Сохранить'}</button></div>
      </form>}
    </section>
  </dialog>
}
export const value = (data: FormData, name: string) => String(data.get(name) ?? '').trim()
export const numeric = (data: FormData, name: string) => Number(value(data,name))

type Column<T> = {label: string; render: (row: T) => ReactNode}
export function DataTable<T extends {id: string}>({rows,columns,edit,actions}: {rows: T[]; columns: Column<T>[]; edit?: (row: T)=>void; actions?: (row: T)=>ReactNode}) {
  const [page,setPage] = useState(0)
  const pageSize = 8
  const pages = Math.max(1,Math.ceil(rows.length/pageSize))
  const current = Math.min(page,pages-1)
  return <>
    <div className="table-scroll" tabIndex={0} aria-label="Таблица записей"><table>
      <thead><tr>{columns.map(column=><th key={column.label} scope="col">{column.label}</th>)}{(edit||actions)&&<th scope="col">Действия</th>}</tr></thead>
      <tbody>{rows.slice(current*pageSize,(current+1)*pageSize).map(row=><tr key={row.id}>{columns.map(column=><td key={column.label}>{column.render(row)}</td>)}{(edit||actions)&&<td><div className="row-actions">{edit&&<button className="icon-button" onClick={()=>edit(row)} aria-label="Редактировать"><Pencil size={17}/></button>}{actions?.(row)}</div></td>}</tr>)}
      {!rows.length&&<tr><td className="empty" colSpan={columns.length+Number(Boolean(edit||actions))}>Записи не найдены</td></tr>}</tbody>
    </table></div>
    <div className="pagination"><span>Записей: {rows.length}</span>{pages>1&&<div><button className="icon-button" aria-label="Предыдущая страница" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={18}/></button><span>{current+1} / {pages}</span><button className="icon-button" aria-label="Следующая страница" disabled={current===pages-1} onClick={()=>setPage(current+1)}><ChevronRight size={18}/></button></div>}</div>
  </>
}

export function ListPanel({title,subtitle,add,addLabel,query,onSearch,placeholder,filters,children}: {
  title:string; subtitle?:string; add?:()=>void; addLabel?:string; query?:string; onSearch?:(value:string)=>void; placeholder?:string; filters?:ReactNode; children:ReactNode
}) {
  return <section className="panel list-panel">
    <PanelHeading title={title} subtitle={subtitle} aside={add&&<button className="button primary" onClick={add}><Plus size={18}/>{addLabel ?? 'Добавить'}</button>}/>
    {(onSearch||filters)&&<div className="toolbar">
      {onSearch&&<label className="search"><Search size={18}/><input type="search" aria-label={placeholder ?? 'Поиск'} placeholder={placeholder ?? 'Поиск'} value={query} onChange={event=>onSearch(event.target.value)}/></label>}
      {filters}
    </div>}
    {children}
  </section>
}
export function Filter({label,options,value,onChange}: {label:string;options:readonly Option[];value:string;onChange:(value:string)=>void}) {
  return <select aria-label={label} value={value} onChange={event=>onChange(event.target.value)}><option value="">{label}</option><Options options={options}/></select>
}
export function Person({name, detail}: {name: string; detail?: string}) {
  return <span className="person"><Avatar name={name}/><span><strong>{name}</strong>{detail&&<small>{detail}</small>}</span></span>
}
