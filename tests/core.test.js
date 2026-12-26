const test = require('node:test')
const assert = require('node:assert/strict')
const core = require('../miniprogram/utils/core')

const day = i => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)
function make(meat, veg, gap = 7) {
  const s = core.emptyState()
  s.settings.gap = gap
  const add = (n, type) => { for (let i = 0; i < n; i++) s.dishes.push({ id: type + i, name: type + i, type, items: '', note: '' }) }
  add(meat, 'meat'); add(veg, 'veg')
  return s
}
// 连续吃 n 天，返回同一道菜的最短间隔
function simulate(s, n) {
  const last = {}
  let min = Infinity
  for (let i = 0; i < n; i++) {
    const { picks } = core.recommend(s, day(i))
    assert.ok(picks.length > 0)
    picks.forEach(p => {
      if (p.dishId in last) min = Math.min(min, i - last[p.dishId])
      last[p.dishId] = i
      core.record(s, s.dishes.find(d => d.id === p.dishId), day(i))
    })
  }
  return min
}

test('菜够时严格隔 7 天', () => {
  assert.ok(simulate(make(7, 7), 400) >= 7)
  assert.ok(simulate(make(12, 9), 400) >= 7)
})
test('菜不够时也不会连着两天', () => {
  for (const [m, v] of [[2, 2], [4, 3], [1, 5]]) assert.ok(simulate(make(m, v), 400) >= 2)
})
test('只有一道菜时照样推荐并说明原因', () => {
  const s = make(1, 0)
  core.record(s, s.dishes[0], day(0))
  const r = core.recommend(s, day(1))
  assert.equal(r.picks.length, 1)
  assert.match(r.picks[0].why, /昨天吃过/)
})
test('没有菜时不出错', () => assert.deepEqual(core.recommend(make(0, 0), day(0)).picks, []))
test('删掉后重新添加的同名菜仍然避开', () => {
  const s = make(2, 0)
  core.record(s, s.dishes[0], day(0))
  s.dishes[0].id = 'new'
  assert.equal(core.recommend(s, day(1)).picks[0].dishId, 'meat1')
})
test('换一道不会换成自己', () => {
  const s = make(3, 0)
  const r = core.recommend(s, day(0))
  s.today = { date: day(0), picks: r.picks, seen: core.addSeen([], r.picks) }
  assert.notEqual(core.swap(s, 0, day(0)).dishId, r.picks[0].dishId)
})
test('忘记确认的推荐，换日后先算吃过', () => {
  const s = make(2, 2)
  s.today = { date: day(0), picks: core.recommend(s, day(0)).picks, seen: [], done: false }
  core.rollover(s, day(1))
  assert.equal(s.today, null)
  assert.equal(s.history.filter(h => h.auto).length, 2)
})
test('凌晨 4 点前算前一天', () => {
  assert.equal(core.dayOf(new Date(2027, 0, 2, 3, 59)), '2027-01-01')
  assert.equal(core.dayOf(new Date(2027, 0, 2, 4, 0)), '2027-01-02')
})
test('再加一道：优先没出现的分类，不重复，也避开刚吃过的', () => {
  const presets = require('../miniprogram/utils/presets')
  for (let i = 0; i < 200; i++) {
    const s = core.emptyState()
    s.dishes = core.seedDishes(presets)
    const soup = s.dishes.filter(d => d.type === 'soup')
    core.record(s, soup[0], day(0))
    s.today = { date: day(1), picks: core.recommend(s, day(1)).picks, seen: [] }
    const p = core.addOne(s, day(1))
    assert.equal(p.type, 'soup')
    assert.notEqual(p.dishId, soup[0].id)
  }
  const one = make(1, 0)
  one.today = { date: day(0), picks: core.recommend(one, day(0)).picks, seen: [] }
  assert.equal(core.addOne(one, day(0)), null)
})
test('示例菜数量够、不重名', () => {
  const d = core.seedDishes(require('../miniprogram/utils/presets'))
  assert.equal(d.length, 27)
  assert.equal(new Set(d.map(x => x.name)).size, 27)
})
test('备份能还原，坏内容被拒绝', () => {
  const s = make(2, 1)
  core.record(s, s.dishes[0], day(0))
  const b = core.parseBackup(JSON.stringify(s))
  assert.deepEqual(b.dishes, s.dishes)
  assert.equal(b.history.length, 1)
  for (const bad of ['', '乱写', '{}', '[]', 'null']) assert.equal(core.parseBackup(bad), null)
})
