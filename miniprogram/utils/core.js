// 纯逻辑：推荐、避重、记录。不调用任何微信接口，方便单独测试。

const TYPES = [
  { key: 'meat', name: '荤菜' },
  { key: 'veg', name: '素菜' },
  { key: 'soup', name: '汤' },
  { key: 'staple', name: '主食' }
]
const TYPE_NAME = {}
TYPES.forEach(t => { TYPE_NAME[t.key] = t.name })

const GAP_MIN = 2 // 最少隔 2 天，保证不会连着两天吃同一道
const GAP_MAX = 30
const NEED_MAX = 4
const PICKS_MAX = 8
const HISTORY_MAX = 3000

const pad = n => (n < 10 ? '0' + n : '' + n)
let seq = 0
const newId = () => Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 1e6).toString(36)

// 凌晨 4 点前算前一天，免得夜宵后跨日
function dayOf(date) {
  const d = new Date(date.getTime() - 4 * 3600 * 1000)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function dayDiff(from, to) {
  const n = s => { const p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) }
  return Math.round((n(to) - n(from)) / 86400000)
}

function agoText(days) {
  if (days === null) return '还没吃过'
  if (days <= 0) return '今天吃过'
  if (days === 1) return '昨天吃过'
  return days + '天前吃过'
}

function emptyState() {
  return {
    version: 1,
    dishes: [],
    history: [],
    settings: { need: { meat: 1, veg: 1, soup: 0, staple: 0 }, gap: 7 },
    today: null
  }
}

// 距上次吃过几天，没吃过返回 null。按 id 或菜名匹配：删掉又重新添加的菜也认得
function daysSince(state, dish, day) {
  let last = null
  state.history.forEach(h => {
    if ((h.dishId === dish.id || h.name === dish.name) && (last === null || h.date > last)) last = h.date
  })
  return last === null ? null : dayDiff(last, day)
}

// 越久没吃越容易被抽中；从没吃过的按 3 倍间隔算
function weight(days, gap) {
  return days === null ? 3 : Math.min(days / gap, 4)
}

function weightedPick(list, rand) {
  let r = rand() * list.reduce((s, x) => s + x.w, 0)
  for (let i = 0; i < list.length; i++) {
    r -= list[i].w
    if (r < 0) return list[i]
  }
  return list[list.length - 1]
}

// 从某类里挑一道。先挑间隔够的；不够就挑隔得最久的，但至少隔 2 天。
function pickOne(state, type, day, used, seen, rand) {
  const gap = state.settings.gap
  const pool = state.dishes
    .filter(d => d.type === type && used.indexOf(d.id) < 0)
    .map(d => { const days = daysSince(state, d, day); return { d, days, w: weight(days, gap) } })
  const ready = pool.filter(x => x.days === null || x.days >= gap)
  const unseen = ready.filter(x => seen.indexOf(x.d.id) < 0)
  const from = unseen.length ? unseen : ready
  if (from.length) return { dishId: weightedPick(from, rand).d.id, type, why: '' }
  const older = pool.filter(x => x.days >= GAP_MIN).sort((a, b) => b.days - a.days)
  const next = older.filter(x => seen.indexOf(x.d.id) < 0)[0] || older[0]
  if (next) return { dishId: next.d.id, type, why: next.days + '天前吃过，可选的' + TYPE_NAME[type] + '不够了' }
  return null
}

// 生成今天的推荐，返回 { picks, notes }
function recommend(state, day, seen, rand) {
  rand = rand || Math.random
  seen = seen || []
  const picks = []
  const notes = []
  const used = []
  const need = state.settings.need
  TYPES.forEach(t => {
    let missing = 0
    for (let i = 0; i < need[t.key]; i++) {
      const p = pickOne(state, t.key, day, used, seen, rand)
      if (p) { picks.push(p); used.push(p.dishId) } else missing++
    }
    if (!missing) return
    const own = state.dishes.filter(d => d.type === t.key).length
    if (!own) notes.push('还没有录入' + t.name + '，今天先空着。')
    else if (own < need[t.key]) notes.push(t.name + '一共只有' + own + '道，凑不够' + need[t.key] + '道。')
    else notes.push('剩下的' + t.name + '昨天或今天刚吃过，今天先不推荐。')
  })
  // 一道都没凑出来时，从全部菜里挑隔得最久的一道，总比没有强
  if (!picks.length && state.dishes.length) {
    const all = state.dishes
      .map(d => { const days = daysSince(state, d, day); return { d, days, k: days === null ? 1e9 : days } })
      .sort((a, b) => b.k - a.k)
    const x = all[0]
    const fresh = x.days === null || x.days >= state.settings.gap
    notes.length = 0
    picks.push({ dishId: x.d.id, type: x.d.type, why: fresh ? '' : agoText(x.days) + '，但没有别的菜可选了' })
  }
  return { picks, notes }
}

// 换掉第 index 道，返回新的一道；没有可换的返回 null
function swap(state, index, day, rand) {
  const t = state.today
  const cur = t.picks[index]
  const used = t.picks.map(p => p.dishId)
  return pickOne(state, cur.type, day, used, t.seen, rand || Math.random)
}

// 在今天的推荐里再加一道：优先还没出现的分类，主食放最后；没有可加的返回 null
function addOne(state, day, rand) {
  rand = rand || Math.random
  const t = state.today
  const used = t.picks.map(p => p.dishId)
  const rank = {}
  TYPES.forEach(x => { rank[x.key] = (x.key === 'staple' ? 4 : 0) + (t.picks.some(p => p.type === x.key) ? 2 : 0) + rand() })
  const found = TYPES.map(x => x.key).sort((a, b) => rank[a] - rank[b])
    .map(k => pickOne(state, k, day, used, t.seen, rand)).filter(Boolean)
  return found.filter(p => !p.why)[0] || found[0] || null
}

// 首次打开时放进去的示例菜：从常见家常菜里每类随机抽几道
const SEED_COUNT = { meat: 8, veg: 8, soup: 8, staple: 3 }
function seedDishes(presets, rand) {
  rand = rand || Math.random
  const out = []
  TYPES.forEach(t => {
    const pool = presets.filter(p => p.type === t.key)
    for (let i = 0; i < SEED_COUNT[t.key] && pool.length; i++) {
      const p = pool.splice(Math.floor(rand() * pool.length), 1)[0]
      out.push({ id: newId(), name: p.name, type: p.type, items: p.items, note: '', seed: true })
    }
  })
  return out
}

function addSeen(seen, picks) {
  const out = seen.slice()
  picks.forEach(p => { if (out.indexOf(p.dishId) < 0) out.push(p.dishId) })
  return out
}

function record(state, dish, day, auto) {
  const dup = state.history.filter(h => h.date === day && (h.dishId === dish.id || h.name === dish.name))[0]
  if (dup) return null
  const h = { id: newId(), date: day, dishId: dish.id, name: dish.name, type: dish.type }
  if (auto) h.auto = true
  state.history.push(h)
  if (state.history.length > HISTORY_MAX) {
    state.history.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    state.history = state.history.slice(-HISTORY_MAX)
  }
  return h.id
}

// 换日：昨天推荐了却没点确认的，先按吃过记下（标为未确认），这样忘记点也不会重复推荐
function rollover(state, day) {
  const t = state.today
  if (!t || t.date === day) return false
  if (!t.done) {
    t.picks.forEach(p => {
      const d = state.dishes.filter(x => x.id === p.dishId)[0]
      if (d) record(state, d, t.date, true)
    })
  }
  state.today = null
  return true
}

function splitItems(text) {
  const out = []
  String(text || '').split(/[\s,，、;；]+/).forEach(s => { if (s && out.indexOf(s) < 0) out.push(s) })
  return out
}

function cleanName(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').slice(0, 30)
}

// 校验备份内容；不合格返回 null
function parseBackup(text) {
  let o
  try { o = JSON.parse(String(text).trim()) } catch (e) { return null }
  if (!o || o.version !== 1 || !Array.isArray(o.dishes) || !Array.isArray(o.history)) return null
  const s = emptyState()
  const ids = {}
  o.dishes.forEach(d => {
    if (!d || typeof d.id !== 'string' || ids[d.id] || !TYPE_NAME[d.type] || !cleanName(d.name)) return
    ids[d.id] = 1
    const x = { id: d.id, name: cleanName(d.name), type: d.type, items: String(d.items || ''), note: String(d.note || '') }
    if (d.seed) x.seed = true
    if (Array.isArray(d.steps)) x.steps = d.steps.map(String).filter(Boolean)
    if (d.minutes > 0) x.minutes = Math.round(d.minutes)
    s.dishes.push(x)
  })
  o.history.forEach(h => {
    if (!h || !/^\d{4}-\d\d-\d\d$/.test(h.date) || !cleanName(h.name)) return
    const r = { id: newId(), date: h.date, dishId: String(h.dishId || ''), name: cleanName(h.name), type: TYPE_NAME[h.type] ? h.type : 'meat' }
    if (h.auto) r.auto = true
    s.history.push(r)
  })
  const set = o.settings || {}
  TYPES.forEach(t => {
    const n = set.need && set.need[t.key]
    if (Number.isInteger(n) && n >= 0 && n <= NEED_MAX) s.settings.need[t.key] = n
  })
  if (Number.isInteger(set.gap) && set.gap >= GAP_MIN && set.gap <= GAP_MAX) s.settings.gap = set.gap
  return s
}

module.exports = {
  TYPES, TYPE_NAME, GAP_MIN, GAP_MAX, NEED_MAX, newId, dayOf, dayDiff, agoText, emptyState, daysSince,
  recommend, swap, addOne, seedDishes, PICKS_MAX, addSeen, record, rollover, splitItems, cleanName, parseBackup
}
