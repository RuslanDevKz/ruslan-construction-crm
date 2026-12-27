import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {register,incoming} from '../server/inquiries.mjs'
import {validateLead} from '../server/intake.mjs'
import {phoneKey} from '../server/phone.mjs'
import {visible} from '../server/auth.mjs'

const manager={id:'m',role:'Менеджер',access:'Активен'}
const other={...manager,id:'second'}
const blank={clients:[],deals:[],tasks:[],employees:[manager,other],projects:[{id:'p'}]}
const form=(props={})=>({name:'Тест',phone:'+7 700 000 12 34',requestId:randomUUID(),source:'Телефон',manager:'m',project:'p',...props})

test('Один номер в форматах сайта, звонка и ручного ввода',()=>{
  for(const phone of ['+7 (700) 000-12-34','8 700 000 12 34','77000001234','7000001234']){
    const input=form({phone,project:'Северный парк'})
    const site=validateLead({name:input.name,requestId:input.requestId,phone,project:input.project,service:'callback',preferred:'В ближайшее время'},'')
    assert.equal(site.digits,'77000001234')
    assert.equal(phoneKey(phone),site.digits)
  }
})

test('Только повтор того же запроса не создаёт новую заявку',()=>{
  const first=form({stage:'Договор подписан'})
  const result=register(blank,manager,first)
  assert.equal(result.data.deals[0].stage,'Новая заявка')
  const retry=register(result.data,manager,first)
  assert.equal(retry.created,false)
  assert.equal(retry.data,result.data)
  const {data}=register(retry.data,manager,form({phone:'87000001234',name:'Второе имя',note:'Позвонить'}))
  assert.equal(data.clients.length,1)
  assert.equal(data.clients[0].name,'Тест')
  const [repeat,original]=data.deals
  assert.equal(repeat.client,original.client)
  assert.equal(repeat.repeat,true)
  assert.equal(repeat.contactName,'Второе имя')
  assert.equal(repeat.contactPhone,'+7 700 000 12 34')
  assert.equal(repeat.history.at(-1).note,'Позвонить')
  assert.equal(original.repeat,false)
  assert.equal(repeat.stage,'Новая заявка')
  assert.ok(Date.parse(repeat.createdAt))
})

test('Совпадение имени при другом телефоне не объединяет клиентов',()=>{
  let data=register(blank,manager,form()).data
  data=register(data,manager,form({source:'Офис',phone:'7000001235'})).data
  assert.equal(data.clients.length,2)
  assert.equal(data.deals[0].repeat,false)
  assert.notEqual(data.deals[0].client,data.deals[1].client)
})

test('Сохраняются назначение, права и история другого менеджера',()=>{
  const initial=register(blank,other,form({manager:other.id})).data
  assert.equal(visible(manager,initial).clients.length,0)
  const {data}=register(initial,manager,form({source:'Ватсап',note:'Повторный звонок'}))
  assert.equal(data.clients,initial.clients)
  assert.equal(data.deals.length,2)
  assert.equal(visible(manager,data).deals.length,1)
  assert.equal(visible(other,data).deals.length,1)
  assert.equal(visible({role:'Руководитель'},data).deals.length,2)
  assert.throws(()=>register(data,manager,form({manager:other.id})),{status:403})
  assert.throws(()=>register(data,{role:'Администратор'},form()),{status:403})
  assert.throws(()=>register(data,manager,form({phone:'123'})),{status:400})
})

test('Дата поступления учитывает переход суток в Астане',()=>{
  const {deal}=incoming({...form(),received:new Date('2026-01-01T19:01:00Z'),history:[]})
  assert.equal(deal.created,'2026-01-02')
  assert.equal(deal.createdAt,'2026-01-01T19:01:00.000Z')
})
