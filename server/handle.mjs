import { register } from './inquiries.mjs'
import { intake } from './intake.mjs'
import { demo, demoStore } from './demo.mjs'
import { refreshDemo } from './demoSync.mjs'
import { login, identity, visible, merge, changeUsers } from './auth.mjs'
import { isDeepStrictEqual } from 'node:util'
import { Client, RequestError } from './Client.mjs'
import { MongoClient } from 'mongodb'

let client
const keys = ['employees','clients','projects','deals','units','visits','tasks','payments']
function valid(data) {
  return data && Object.keys(data).length === keys.length && keys.every(key => {
    const rows = data[key]
    return Array.isArray(rows) && rows.every(row => typeof row?.id === 'string' && row.id) &&
      new Set(rows.map(row => row.id)).size === rows.length
  }) && data.deals.every(row => Array.isArray(row.history))
}

export default async function handle(req, res, local, path) {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  function send(status, body) {
    res.statusCode = status
    res.end(JSON.stringify(body))
  }
  if (!process.env.MONGODB_URI) return send(503, {error:'Missing database configuration'})
  try {
    client ??= new MongoClient(process.env.MONGODB_URI.trim(), {serverSelectionTimeoutMS: 6000, maxPoolSize: 5})
    if(path==='/leads')return await intake(client,req,res,send,local)
    const match = /^\/clients(?:\/([\w-]+))?\/?$/.exec(path)
    if (path==='/auth' && req.method!=='POST') return send(405,{})
    if (!match && path!=='/demo' && path!=='/crm' && path!=='/auth') return send(404,{})
    const method = req.method
    if (path==='/demo' && !['GET','POST','PUT'].includes(method)) return send(405,{})
    if (path!=='/demo' && path!=='/auth' && !(match ? (match[1] ? ['GET','PUT','PATCH','DELETE'] : ['GET','POST']) : ['GET','POST','PUT']).includes(method)) {
      return send(405,{})
    }
    let body
    if (['POST','PUT','PATCH'].includes(method)) {
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415,{})
      body = req.body
      if (body === undefined) {
        let raw = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          raw += chunk
          if (raw.length > 4000000) return send(413,{})
        }
        body = JSON.parse(raw)
      }
    }
    const db = client.db()
    if (path==='/demo') return send(...await demo(demoStore(db.collection('demo_snapshots'),db.collection('public_demos')),req,res,body,local,valid))
    if (path==='/auth') return send(...await login(db,req,res,body,local))
    const primary = db.collection('workspaces')
    const result = await client.withSession(session=>session.withTransaction(async()=>{
      let doc = await primary.findOne({_id:'main',clientSchema:1},{session})
      if (!doc) throw new RequestError(503,'Run db:init')
      const user = await identity(db,session,req,doc)
      if (!user) return [401,{setup:local && !(await db.collection('accounts').findOne({_id:'owner'},{session}))}]
      // Select the namespace exclusively from the authenticated server-side account.
      const collection = user.sandbox ? db.collection('lesson_workspaces') : primary
      if (user.sandbox) {
        doc = await collection.findOne({_id:'main',clientSchema:1},{session})
        if (!doc) return [503,{}]
      }
      const model = new Client(db,session,user.sandbox?'lesson_clients':'clients')
      const filter = {_id:'main',version:doc.version}
      if (match) {
        if (user.role!=='Владелец' && user.role!=='Руководитель') return [403,{}]
        if (req.headers['if-match'] && req.headers['if-match']!==String(doc.version)) return [412,{}]
        const response = await model.handle(method,match[1],body,doc.data)
        if (method!=='GET') await collection.updateOne(filter,{$inc:{version:1}},{session})
        return response
      }
      const before = await model.list()
      const full = {...doc.data,clients:before}
      if (method==='GET') return [200,{version:doc.version,user,data:visible(user,full)}]
      if(method==='POST'){
        if(body?.action!=='createLead')throw new RequestError(400,'Unknown action')
        const result=register(full,user,body)
        if(result.created){
          const {clients,...data}=result.data
          // Write the shared workspace first to serialize concurrent phone lookups.
          await collection.updateOne(filter,{$set:{data},$inc:{version:1}},{session})
          await model.sync(before,clients,data.employees)
        }
        return [result.created?201:200,{version:doc.version+Number(result.created),user,data:visible(user,result.data)}]
      }
      if (!Number.isSafeInteger(body?.version) || !valid(body.data)) throw new RequestError(400,'Invalid CRM data')
      if (body.version!==doc.version) throw new RequestError(409,'Version conflict')
      const {clients,...data} = merge(user,full,body.data)
      if (!isDeepStrictEqual(data.employees,doc.data.employees) || body.reset)
        await changeUsers(db,session,user,data,body.reset)
      await model.sync(before,clients,data.employees)
      await collection.updateOne(filter,{$set:{data},$inc:{version:1}},{session})
      return [200,{version:doc.version+1}]
    },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}}))
    if(method!=='GET'&&result[0]>=200&&result[0]<300)await refreshDemo(client)
    return send(...result)
  } catch (error) {
    if (error instanceof RequestError) return send(error.status,{error:error.message})
    if (error.code===11000) return send(409,{error:'Duplicate client id or phone'})
    if (error instanceof SyntaxError) return send(400,{})
    console.error('CRM database error',error.name,error.code)
    return send(503,{error:'Database unavailable'})
  }
}

