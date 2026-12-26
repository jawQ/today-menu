// 读写手机本地缓存。所有页面共用这一份状态。
const core = require('./core')
const presets = require('./presets')
const KEY = 'today_menu_v1'
let state = null
let onChange = () => {}

function load() {
  if (state) return state
  // 读取出错时直接抛出，绝不能当成空数据再写回去
  const raw = wx.getStorageSync(KEY)
  state = raw && raw.version === 1 ? raw : core.emptyState()
  if (!raw) {
    // 第一次打开：放一批示例菜。清空后不会再放，因为那时已经有存档了
    state.dishes = core.seedDishes(presets)
    try { wx.setStorageSync(KEY, state) } catch (e) { /* 下次修改时会再保存 */ }
  }
  return state
}

const today = () => core.dayOf(new Date())

// 取当前状态，并处理换日
function get() {
  load()
  if (state.today && state.today.date !== today()) update(s => { core.rollover(s, today()) })
  return state
}

// 在副本上修改，保存成功才生效；失败时提示并保持原样
function update(fn) {
  const next = JSON.parse(JSON.stringify(load()))
  const result = fn(next)
  if (result === false) return false
  try {
    wx.setStorageSync(KEY, next)
  } catch (e) {
    wx.showToast({ title: '没有保存成功，请重试', icon: 'none' })
    return false
  }
  state = next
  onChange()
  return true
}

// 云同步用：raw 不处理换日，receive 写入云端数据且不再触发同步
const raw = () => load()
function receive(next) {
  try {
    wx.setStorageSync(KEY, next)
  } catch (e) {
    return false
  }
  state = next
  return true
}
const listen = fn => { onChange = fn }

const replace = next => update(s => {
  Object.keys(s).forEach(k => { delete s[k] })
  Object.assign(s, next)
})

const nameTaken = (name, exceptId) => get().dishes.some(d => d.name === name && d.id !== exceptId)

function saveDish(d) {
  return update(s => {
    const old = s.dishes.filter(x => x.id === d.id)[0]
    if (!old) { s.dishes.push(Object.assign({ id: core.newId() }, d)); return }
    Object.assign(old, d)
    if (old.steps === undefined) delete old.steps
    if (old.minutes === undefined) delete old.minutes
    delete old.seed // 改过就算自己的菜
    s.history.forEach(h => { if (h.dishId === d.id) { h.name = d.name; h.type = d.type } })
    if (s.today) s.today.picks.forEach(p => { if (p.dishId === d.id) p.type = d.type })
  })
}

function addDishes(list) {
  let n = 0
  const ok = update(s => {
    list.forEach(d => {
      const name = core.cleanName(d.name)
      if (!name || s.dishes.some(x => x.name === name)) return
      s.dishes.push({ id: core.newId(), name, type: d.type, items: d.items || '', note: '' })
      n++
    })
    return n > 0
  })
  return ok ? n : 0
}

function removeDish(id) {
  return update(s => {
    s.dishes = s.dishes.filter(d => d.id !== id)
    if (s.today && !s.today.done) {
      s.today.picks = s.today.picks.filter(p => p.dishId !== id)
      if (!s.today.picks.length) s.today = null
    }
  })
}

function clearSeeds() {
  return update(s => {
    const gone = s.dishes.filter(d => d.seed).map(d => d.id)
    s.dishes = s.dishes.filter(d => !d.seed)
    if (s.today && !s.today.done) {
      s.today.picks = s.today.picks.filter(p => gone.indexOf(p.dishId) < 0)
      if (!s.today.picks.length) s.today = null
    }
  })
}

module.exports = { raw, receive, listen, clearSeeds, get, update, replace, today, nameTaken, saveDish, addDishes, removeDish }
