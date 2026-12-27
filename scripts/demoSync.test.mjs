import test from 'node:test'
import assert from 'node:assert/strict'
import {projectDemo} from '../server/demoProjection.mjs'
import {demo} from '../server/demo.mjs'

const marker='PRIVATE_ONLY'
const date='2026-12-11'
function fixture(){
  const person={name:marker,email:marker,phone:'+7 000 900 00 00',unknown:marker}
  return {
    employees:[{id:'manager',...person,role:'Менеджер',access:'Активен'}],
    clients:[{id:'customer',...person,manager:'manager',contact:date}],
    projects:[{id:'project',name:marker,address:marker}],
    units:[{id:'flat',deal:'sale',project:'project',status:'Продана',price:123456789,block:marker}],
    deals:[{id:'sale',client:'customer',manager:'manager',project:'project',contract:marker,
      contactName:marker,contactPhone:'80009000001',requestId:marker,source:'Сайт',
      history:[{at:date,note:marker,comment:true}],created:date,signed:date,bookings:[date],
      stage:'Договор подписан',reason:marker,method:marker}],
    tasks:[{id:'task',deal:'sale',manager:'manager',title:marker,due:date+'T12:00',status:'Открыта'}],
    payments:[{id:'pay',unit:'flat',amount:123456789,status:'Оплачен',paidAt:date}],
    visits:[{id:'show',client:'customer',project:'project',date,time:marker,status:'Подтверждён'}]
  }
}

test('projection remaps relations and keeps report events without private fields',()=>{
  const source=fixture()
  const d=projectDemo(source)
  assert.deepEqual(source,fixture())
  assert.doesNotMatch(JSON.stringify(d),/PRIVATE_ONLY|123456789|900 00 0[01]/)
  for(const k of Object.keys(source)){
    assert.equal(d[k].length,source[k].length)
    assert.notEqual(d[k][0].id,source[k][0].id)
  }
  const deal=d.deals[0]
  assert.equal(deal.client,d.clients[0].id)
  assert.equal(deal.manager,d.employees[0].id)
  assert.equal(deal.project,d.projects[0].id)
  assert.equal(d.units[0].deal,deal.id)
  assert.equal(d.payments[0].unit,d.units[0].id)
  assert.equal(d.visits[0].client,deal.client)
  assert.equal(d.tasks[0].deal,deal.id)
  assert.deepEqual(deal.bookings,[date])
  assert.equal(deal.signed,date)
  assert.equal(deal.stage,source.deals[0].stage)
  assert.equal(d.payments[0].paidAt,date)
  source.deals[0].client='missing'
  assert.throws(()=>projectDemo(source),/Broken reference/)
})

test('only edited sessions stay pinned and stale updates cannot overwrite them',async()=>{
  let snapshot={data:projectDemo(fixture()),version:'a'}
  const sessions=new Map()
  const store={snapshot:()=>snapshot,session:id=>sessions.get(id),
    save(id,version,next){sessions.set(id,next);return true}}
  const request=(sid,body)=>demo(store,{headers:{cookie:'crm_preview='+sid.repeat(64)},method:body?'PUT':'GET'},
    {setHeader(){}},body,true,()=>true)
  const edit=structuredClone(snapshot)
  edit.data.tasks[0].title='personal'
  assert.equal((await request('a',edit))[0],200)
  snapshot={data:projectDemo(fixture()),version:'b'}
  assert.equal((await request('a'))[1].data.tasks[0].title,'personal')
  assert.equal((await request('b'))[1].version,'b')
  assert.equal((await request('a',edit))[0],409)
  assert.equal((await request('b',edit))[0],409)
  assert.equal(sessions.size,1)
})
