// 两台手机同步时的合并规则。小程序和云函数用同一份（cloudfunctions/menu/merge.js 是它的副本）。
// 做法：手机只上传“上次同步之后改了什么”，云端把改动套在最新数据上。

const HISTORY_CAP = 600 // 云端保留的吃过记录条数，避免单次调用超过约 100KB

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const byId = list => list.reduce((m, x) => { m[x.id] = x; return m }, {})

function diffList(base, next) {
  const old = byId(base)
  const now = byId(next)
  return {
    put: next.filter(x => !same(old[x.id], x)).map(x => ({ item: x, isNew: !old[x.id] })),
    del: base.filter(x => !now[x.id]).map(x => x.id)
  }
}

function diff(base, next) {
  const settings = {}
  Object.keys(next.settings.need).forEach(k => { if (next.settings.need[k] !== base.settings.need[k]) settings[k] = next.settings.need[k] })
  const d = {
    dishes: diffList(base.dishes, next.dishes),
    history: diffList(base.history, next.history),
    need: settings
  }
  if (next.settings.gap !== base.settings.gap) d.gap = next.settings.gap
  if (!same(base.today, next.today)) d.today = { value: next.today, prevDate: base.today ? base.today.date : null }
  return d
}

function isEmpty(d) {
  return !d.dishes.put.length && !d.dishes.del.length && !d.history.put.length && !d.history.del.length &&
    !Object.keys(d.need).length && d.gap === undefined && !d.today
}

// 删除优先：别人删掉的条目，不会因为我改过它又冒出来
function applyList(list, change) {
  const out = list.filter(x => change.del.indexOf(x.id) < 0)
  change.put.forEach(p => {
    const i = out.findIndex(x => x.id === p.item.id)
    if (i >= 0) out[i] = p.item
    else if (p.isNew) out.push(p.item)
  })
  return out
}

function apply(state, d) {
  const s = JSON.parse(JSON.stringify(state))
  s.dishes = applyList(s.dishes, d.dishes)

  // 两个人加了同名的菜，只留先到的那道
  const names = {}
  const alias = {}
  s.dishes = s.dishes.filter(x => {
    if (names[x.name]) { alias[x.id] = names[x.name]; return false }
    names[x.name] = x.id
    return true
  })

  // 自动补记的记录：那天已经有人确认过吃了什么，就不再补
  const confirmed = {}
  s.history.forEach(h => { if (!h.auto) confirmed[h.date] = true })
  d = Object.assign({}, d, { history: { del: d.history.del, put: d.history.put.filter(p => !(p.isNew && p.item.auto && confirmed[p.item.date])) } })
  const seen = {}
  s.history = applyList(s.history, d.history).filter(h => {
    const k = h.date + '|' + h.name
    if (seen[k]) return false
    seen[k] = true
    return true
  })

  Object.assign(s.settings.need, d.need)
  if (d.gap !== undefined) s.settings.gap = d.gap

  if (d.today) {
    const v = d.today.value
    const cur = s.today
    // 过期手机的换日操作不能盖掉对方今天刚选好的菜
    if (v ? !cur || v.date >= cur.date : !cur || cur.date === d.today.prevDate) s.today = v
  }

  const fix = o => { if (alias[o.dishId]) o.dishId = alias[o.dishId] }
  s.history.forEach(fix)
  if (s.today) s.today.picks.forEach(fix)
  return s
}

function trim(state) {
  if (state.history.length <= HISTORY_CAP) return state
  const history = state.history.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-HISTORY_CAP)
  return Object.assign({}, state, { history })
}

// 新手机第一次连上时：以云端数据为准，再带上本机自己加过的菜和记录（示例菜不带）
function joinState(remote, mine) {
  const s = JSON.parse(JSON.stringify(remote))
  const have = {}
  s.dishes.forEach(d => { have[d.name] = d.id })
  mine.dishes.forEach(d => { if (!d.seed && !have[d.name]) { s.dishes.push(d); have[d.name] = d.id } })
  const seen = {}
  s.history.forEach(h => { seen[h.date + '|' + h.name] = true })
  mine.history.forEach(h => { if (!seen[h.date + '|' + h.name]) s.history.push(h) })
  return s
}

module.exports = { HISTORY_CAP, diff, apply, isEmpty, trim, joinState }
