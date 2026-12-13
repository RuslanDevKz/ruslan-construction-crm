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
  const password = process.env.CRM_PASSWORD
  if (password) {
    if (req.headers.authorization !== 'Basic ' + Buffer.from('crm:' + password).toString('base64')) {
      res.setHeader('WWW-Authenticate','Basic realm="CRM"')
      return send(401, {error:'Unauthorized'})
    }
  } else if (local !== true) return send(503, {error:'Set CRM_PASSWORD'})
  if (!process.env.MONGODB_URI) return send(503, {error:'Missing database configuration'})
  try {
    client ??= new MongoClient(process.env.MONGODB_URI, {serverSelectionTimeoutMS: 6000, maxPoolSize: 5})
    const match = /^\/clients(?:\/([\w-]+))?\/?$/.exec(path)
    if (!match && path!=='/crm') return send(404,{})
    const method = req.method
    if (!(match ? (match[1] ? ['GET','PUT','PATCH','DELETE'] : ['GET','POST']) : ['GET','PUT']).includes(method)) {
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
    const collection = db.collection('workspaces')
    const result = await client.withSession(session=>session.withTransaction(async()=>{
      const doc = await collection.findOne({_id:'main',clientSchema:1},{session})
      if (!doc) throw new RequestError(503,'Run db:init')
      const model = new Client(db,session)
      const filter = {_id:'main',version:doc.version}
      if (match) {
        const response = await model.handle(method,match[1],body,doc.data)
        if (method!=='GET') await collection.updateOne(filter,{$inc:{version:1}},{session})
        return response
      }
      const before = await model.list()
      if (method==='GET') return [200,{version:doc.version,data:{...doc.data,clients:before}}]
      if (!Number.isSafeInteger(body?.version) || !valid(body.data)) throw new RequestError(400,'Invalid CRM data')
      if (body.version!==doc.version) throw new RequestError(409,'Version conflict')
      const {clients,...data} = body.data
      await model.sync(before,clients,data.employees)
      await collection.updateOne(filter,{$set:{data},$inc:{version:1}},{session})
      return [200,{version:doc.version+1}]
    },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}}))
    return send(...result)
  } catch (error) {
    if (error instanceof RequestError) return send(error.status,{error:error.message})
    if (error.code===11000) return send(409,{error:'Duplicate client id or phone'})
    if (error instanceof SyntaxError) return send(400,{})
    console.error('CRM database error',error.name,error.code)
    return send(503,{error:'Database unavailable'})
  }
}
