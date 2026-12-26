const test = require('node:test')
const assert = require('node:assert/strict')
const merge = require('../miniprogram/utils/merge')
const core = require('../miniprogram/utils/core')
const { handle } = require('../cloudfunctions/menu/handler')

const copy = o => JSON.parse(JSON.stringify(o))
const dish = (id, name = id, extra) => Object.assign({ id, name, type: 'meat', items: '', note: '' }, extra)
const state = (...dishes) => Object.assign(core.emptyState(), { dishes })
// 两台手机各自在同一份底稿上改，先后传到云端
function both(base, a, b) {
  const x = copy(base), y = copy(base)
  a(x); b(y)
  return merge.apply(merge.apply(base, merge.diff(base, x)), merge.diff(base, y))
}
const names = s => s.dishes.map(d => d.name).sort()

test('两人改不同的内容都保留', () => {
  const r = both(state(dish('a'), dish('b')),
    s => { s.dishes.push(dish('c')); s.settings.gap = 5 },
    s => { s.dishes[1].note = '少辣'; s.settings.need.soup = 1 })
  assert.deepEqual(names(r), ['a', 'b', 'c'])
  assert.equal(r.dishes[1].note, '少辣')
  assert.equal(r.settings.gap, 5)
  assert.equal(r.settings.need.soup, 1)
})
test('删除优先于修改', () => {
  const r = both(state(dish('a'), dish('b')), s => { s.dishes.shift() }, s => { s.dishes[0].note = '改过' })
  assert.deepEqual(names(r), ['b'])
})
test('两人加了同名菜只留一道，记录指向留下的那道', () => {
  const r = both(state(), s => s.dishes.push(dish('a', '红烧肉')), s => { s.dishes.push(dish('b', '红烧肉')); core.record(s, s.dishes[0], '2027-01-01') })
  assert.equal(r.dishes.length, 1)
  assert.equal(r.history[0].dishId, 'a')
})
test('同一天同一道菜只记一次；已确认的那天不再自动补记', () => {
  const base = state(dish('a'), dish('b'))
  const r = both(base, s => core.record(s, s.dishes[0], '2027-01-01'), s => { core.record(s, s.dishes[0], '2027-01-01'); core.record(s, s.dishes[1], '2027-01-01', true) })
  assert.deepEqual(r.history.map(h => h.dishId), ['a'])
})
test('过期手机换日清空今天，不会盖掉对方刚选的', () => {
  const base = state(dish('a'))
  base.today = { date: '2027-01-01', picks: [], seen: [] }
  const fresh = s => { s.today = { date: '2027-01-02', picks: [{ dishId: 'a', type: 'meat' }], seen: [] } }
  assert.equal(both(base, fresh, s => { s.today = null }).today.date, '2027-01-02')
  assert.equal(both(base, () => {}, s => { s.today = null }).today, null)
})
test('新手机连上时带上自己的菜，丢掉示例菜', () => {
  const r = merge.joinState(state(dish('a')), state(dish('x', 'a'), dish('y', '自己的'), dish('z', '示例', { seed: true })))
  assert.deepEqual(names(r), ['a', '自己的'])
})
test('云端记录有上限', () => {
  const s = state()
  s.history = Array.from({ length: merge.HISTORY_CAP + 50 }, (_, i) => ({ id: 'h' + i, date: '2027-01-01', name: 'n' + i }))
  assert.equal(merge.trim(s).history.length, merge.HISTORY_CAP)
})

// 内存版云数据库
function fakeDb() {
  const docs = []
  const collection = () => ({
    where: q => ({ limit: () => ({ get: async () => ({ data: copy(docs.filter(d => d._id === q._id)) }) }) }),
    add: async ({ data }) => { if (docs.some(d => d._id === data._id)) throw new Error('duplicate'); docs.push(copy(data)) },
    doc: id => ({
      get: async () => ({ data: copy(docs.find(d => d._id === id)) }),
      set: async ({ data }) => { docs[docs.findIndex(d => d._id === id)] = Object.assign({ _id: id }, copy(data)) }
    })
  })
  return { docs, collection, runTransaction: async fn => fn({ collection }) }
}

test('云函数：第一台建数据，之后两台读写同一份', async () => {
  const db = fakeDb()
  assert.equal((await handle(db, 'me', { action: 'sync' })).empty, true)
  const a = await handle(db, 'me', { action: 'sync', state: state(dish('a')) })
  const b = await handle(db, 'ta', { action: 'sync', state: state(dish('other')) })
  assert.deepEqual(names(b.state), ['a'])
  assert.equal(db.docs.length, 1)
  const next = copy(b.state)
  next.dishes.push(dish('b'))
  await handle(db, 'me', { action: 'sync', version: b.version, delta: merge.diff(b.state, next) })
  const got = await handle(db, 'me', { action: 'sync', version: a.version })
  assert.deepEqual(names(got.state), ['a', 'b'])
  assert.equal((await handle(db, 'me', { action: 'sync', version: got.version })).unchanged, true)
})

test('云函数：第三个人读不到也改不了', async () => {
  const db = fakeDb()
  await handle(db, 'me', { action: 'sync', state: state(dish('a')) })
  await handle(db, 'ta', { action: 'sync' })
  const next = state(dish('a'), dish('x'))
  const r = await handle(db, 'friend', { action: 'sync', version: 1, delta: merge.diff(state(dish('a')), next) })
  assert.deepEqual(r, { ok: false, error: 'guest' })
  assert.deepEqual(names((await handle(db, 'ta', { action: 'sync' })).state), ['a'])
  assert.equal((await handle(db, '', { action: 'sync' })).ok, false)
})
