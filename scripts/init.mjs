import { MongoClient } from 'mongodb'
import { deepStrictEqual } from 'node:assert'
const initialData = {clients:[],employees:[],projects:[],deals:[],units:[],visits:[],tasks:[],payments:[]}
import { Client } from '../server/Client.mjs'

const client = new MongoClient(process.env.MONGODB_URI)
const db = client.db()
const workspaces = db.collection('workspaces')
try {
  await db.collection('lead_limits').createIndex({expires:1},{expireAfterSeconds:0})
  await db.collection('public_demos').createIndex({expires:1},{expireAfterSeconds:0})
  await new Client(db).index()
  await client.withSession(session=>session.withTransaction(async()=>{
    const model = new Client(db,session)
    const doc = await workspaces.findOne({_id:'main'},{session})
    if (doc?.clientSchema===1) return
    const {clients,...data} = doc ? doc.data : initialData
    if (!Array.isArray(clients) || (await model.list()).length) throw new Error('Unexpected migration state')
    await model.sync([],clients,data.employees)
    deepStrictEqual(await model.list(),clients)
    if (doc) {
      await workspaces.updateOne({_id:'main'},{
        $unset:{'data.clients':''},$set:{clientSchema:1},$inc:{version:1}
      },{session})
    } else {
      await workspaces.insertOne({_id:'main',clientSchema:1,version:1,data},{session})
    }
  },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}}))
  console.log('Clients ready:',await db.collection('clients').countDocuments())
} catch(error) {
  console.error('Initialization failed',error.name,error.code)
  process.exitCode=1
} finally {
  await client.close()
}
