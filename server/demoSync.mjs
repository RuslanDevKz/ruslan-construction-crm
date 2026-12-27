import {randomUUID} from 'node:crypto'
import {projectDemo} from './demoProjection.mjs'

// Only the trusted publisher reads the primary workspace. Public demo requests
// never invoke it. Consistent reads and a version guard prevent mixed snapshots.
const schema=2
export async function syncDemo(client){
  const db=client.db()
  const target=db.collection('demo_snapshots')
  const source=db.collection('workspaces')
  const key={_id:'main',clientSchema:1}
  const [last,current]=await Promise.all([
    target.findOne({_id:'published'},{projection:{sourceVersion:1,schema:1}}),
    source.findOne(key,{projection:{version:1}})
  ])
  if(!Number.isSafeInteger(current?.version))throw new Error('Workspace unavailable')
  if(last&&(last.schema>schema||last.sourceVersion>current.version||(last.schema===schema&&last.sourceVersion===current.version)))return false
  const snapshot=await client.withSession(session=>session.withTransaction(async()=>{
    const doc=await source.findOne(key,{session})
    const clients=await db.collection('clients').find({},{session,projection:{id:1,manager:1,contact:1,phone:1,_id:0}})
      .sort({_id:-1}).toArray()
    const data=projectDemo({...doc.data,clients})
    if(Buffer.byteLength(JSON.stringify(data))>2000000)throw new Error('Demo too large')
    return {_id:'published',schema,sourceVersion:doc.version,version:randomUUID(),data}
  },{readConcern:{level:'snapshot'}}))
  try{
    const filter={_id:'published', $or:[
      {schema,sourceVersion:{$lt:snapshot.sourceVersion}},
      {schema:{$exists:false},sourceVersion:{$lte:snapshot.sourceVersion}},
      {schema:{$lt:schema},sourceVersion:{$lte:snapshot.sourceVersion}}
    ]}
    const result=await target.replaceOne(filter,snapshot,{upsert:true})
    return Boolean(result.modifiedCount||result.upsertedCount)
  }catch(error){
    // Another publisher already committed this revision or a newer one.
    if(error.code===11000)return false
    throw error
  }
}

export async function refreshDemo(client){
  try{await syncDemo(client)}
  catch{console.error('Demo refresh failed. Keeping the last published copy.')}
}
