const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const base = '../miniprogram/utils/'
const presets = require(base + 'presets')
const recipes = require(base + 'recipes')
const art = require(base + 'art')
const share = require(base + 'share')
const stats = require(base + 'stats')
const core = require(base + 'core')

const image = f => fs.existsSync(path.join(__dirname, '../miniprogram/images', f + '.png'))

test('每道示例菜都有做法，用到的图片都在', () => {
  for (const p of presets) {
    const r = recipes.find(p.name)
    assert.ok(r && r.steps.length && r.minutes > 0, p.name)
    art.dishArt(p).pieces.forEach(x => assert.ok(image('i/' + x.s), x.s))
    r.steps.forEach(t => {
      const s = art.stepArt(t, p.items)
      assert.ok(image('a/' + s.action), s.action)
      s.extra.forEach(x => assert.ok(image('i/' + x), x))
    })
  }
})

// 微信传给页面的参数可能是原样，也可能已经解过码
const open = (q, decoded) => {
  const i = q.indexOf('=')
  const v = q.slice(i + 1)
  return share.decode({ [q.slice(0, i)]: decoded ? decodeURIComponent(v) : v })
}

test('转发链接能还原出菜谱', () => {
  const own = { name: '我家 100% 的鸡翅 & 土豆', type: 'meat', items: '鸡翅 土豆', note: '少盐=好', steps: ['先煎', '再焖'], minutes: 40 }
  for (const decoded of [false, true]) {
    assert.deepEqual(open(share.encode(own), decoded), own)
    assert.equal(open(share.encode(presets[0]), decoded).name, presets[0].name)
  }
  assert.ok(share.encode(presets[0]).startsWith('n='))
  assert.equal(share.decode({ d: 'xx' }), null)
  assert.equal(share.decode({ n: '没有这道' }), null)
  assert.equal(share.decode({}), null)
})

test('备份保留做法和时间', () => {
  const s = core.emptyState()
  s.dishes.push({ id: 'a', name: '菜', type: 'veg', items: '', note: '', steps: ['炒'], minutes: 5 })
  assert.deepEqual(core.parseBackup(JSON.stringify(s)).dishes[0], s.dishes[0])
})

test('统计：连续天数、常做排行、月历', () => {
  const h = (date, name) => ({ id: date + name, date, name, type: 'meat' })
  const list = [h('2026-12-31', 'a'), h('2027-01-01', 'a'), h('2027-01-02', 'b'), h('2027-01-02', 'a')]
  assert.equal(stats.streak(list, '2027-01-02'), 3)
  assert.equal(stats.streak(list, '2027-01-03'), 3)
  assert.equal(stats.streak(list, '2027-01-04'), 0)
  assert.deepEqual(stats.top(list, 5).map(x => [x.name, x.times]), [['a', 3], ['b', 1]])
  assert.deepEqual(stats.summary(list, '2027-01-02'), { dishes: 3, days: 2, kinds: 2, streak: 3 })
  const cells = stats.calendar(list, '2027-01', '2027-01-02')
  assert.equal(cells.filter(c => c.n === '').length, 4)
  assert.equal(cells.length, 35)
  assert.equal(stats.nextMonth('2027-01', -1), '2026-12')
  assert.equal(stats.nextMonth('2026-12', 1), '2027-01')
})
