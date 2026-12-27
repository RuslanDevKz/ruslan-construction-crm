import {test} from 'node:test'
import assert from 'node:assert/strict'
import {taskLane,moveWindow} from '../src/taskSchedule.ts'

const now='2026-12-30T14:10'
const task=(due,status='Открыта')=>({status,due})

test('Срок в текущем дне и границы календарных колонок',()=>{
  const cases=[
    ['2026-12-29T23:59','Просроченные'],
    ['2026-12-30T14:10','Просроченные'],
    ['2026-12-30T14:11','Сегодня'],
    ['2026-12-31T00:00','Завтра'],
    ['2027-01-01T23:59','Послезавтра'],
    ['2027-01-02T00:00','Ближайшие 7 дней'],
    ['2027-01-06T23:59','Ближайшие 7 дней'],
    ['2027-01-07T00:00','Позже'],
    ['','Без срока']
  ]
  for(const [due,lane] of cases)assert.equal(taskLane(task(due),now),lane)
})

test('Статус имеет приоритет над сроком',()=>{
  assert.equal(taskLane(task('2026-11-12T12:00','Выполнена'),now),'Выполненные')
  assert.equal(taskLane(task('2026-11-12T12:00','Отменена'),now),'Отменённые')
})

test('Пересчёт в полночь и при наступлении срока не изменяет запись',()=>{
  const item=Object.freeze(task('2027-01-01T00:01'))
  assert.equal(taskLane(item,'2026-12-31T23:59'),'Завтра')
  assert.equal(taskLane(item,'2027-01-01T00:00'),'Сегодня')
  assert.equal(taskLane(item,'2027-01-01T00:01'),'Просроченные')
})

test('Границы переноса совпадают с расчётом колонок',()=>{
  assert.equal(moveWindow('Просроченные',now),undefined)
  assert.equal(moveWindow('Завтра','2028-02-28T00:00').date,'2028-02-29')
  assert.equal(moveWindow('Послезавтра',now).date,'2027-01-01')
  assert.deepEqual(moveWindow('Ближайшие 7 дней',now),{min:'2027-01-02T00:00',max:'2027-01-06T23:59'})
  assert.deepEqual(moveWindow('Позже',now),{min:'2027-01-07T00:00'})
})
