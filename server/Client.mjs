import {phoneKey as normalizePhone} from './phone.mjs'
import { isDeepStrictEqual } from 'node:util'
import { randomUUID } from 'node:crypto'

export class RequestError extends Error {
  constructor(status,message) {
    super(message)
    this.status = status
  }
}

const fields = ['id','name','phone','email','manager','contact']
function document(row) {
  if (!row || Object.keys(row).length !== fields.length ||
      !fields.every(key => typeof row[key] === 'string') ||
      !/^[\w-]+$/.test(row.id) || !row.name.trim()) {
    throw new RequestError(400,'Invalid client')
  }
  const phoneKey = normalizePhone(row.phone)
  if (!/^7\d{10}$/.test(phoneKey)) throw new RequestError(400,'Invalid phone')
  return {...row,phoneKey}
}

export class Client {
  constructor(db,session,collection='clients') {
    this.rows = db.collection(collection)
    this.options = {session}
  }

  async index() {
    await this.rows.createIndex({id:1},{unique:true})
    await this.rows.createIndex({phoneKey:1},{unique:true})
  }

  list() {
    return this.rows.find({}, {...this.options,projection:{_id:0,phoneKey:0}})
      .sort({_id:-1}).toArray()
  }

  async sync(before,after,employees) {
    const old = new Map(before.map(row=>[row.id,row]))
    const incoming = new Set(after.map(row=>row.id))
    if (incoming.size !== after.length || before.some(row=>!incoming.has(row.id))) {
      throw new RequestError(409,'Use DELETE for individual clients')
    }
    const writes = []
    for (const row of [...after].reverse()) {
      const previous = old.get(row.id)
      if (isDeepStrictEqual(previous,row)) continue
      const value = document(row)
      if (row.manager && row.manager !== previous?.manager && !employees.some(e=>e.id===row.manager)) {
        throw new RequestError(400,'Unknown manager')
      }
      writes.push(previous
        ? {replaceOne:{filter:{id:row.id},replacement:value}}
        : {insertOne:{document:value}})
    }
    if (writes.length) await this.rows.bulkWrite(writes,this.options)
  }

  async handle(method,id,body,data) {
    const rows = await this.list()
    const current = rows.find(row=>row.id===id)
    if (id && !current) throw new RequestError(404,'Client not found')
    if (method==='GET') return [200,id ? current : rows]
    if (method==='DELETE' && id) {
      if ([...data.deals,...data.visits].some(row=>row.client===id)) {
        throw new RequestError(409,'Client has related records')
      }
      await this.rows.deleteOne({id},this.options)
      return [204]
    }
    if (!body || typeof body!=='object' || Array.isArray(body)) throw new RequestError(400,'Invalid body')
    if (method==='POST' && !id) {
      const row = {id:randomUUID(),email:'',manager:'',contact:'',...body}
      await this.sync([], [row],data.employees)
      return [201,row]
    }
    if (id && ['PUT','PATCH'].includes(method)) {
      if ('id' in body && body.id!==id) throw new RequestError(400,'Immutable id')
      const row = method==='PATCH' ? {...current,...body} : {...body,id}
      await this.sync([current],[row],data.employees)
      return [200,row]
    }
    throw new RequestError(405,'Method not allowed')
  }
}
