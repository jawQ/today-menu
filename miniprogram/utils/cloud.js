// 两台手机同步同一份数据。没配置云环境时全部跳过
const { CLOUD_ENV } = require('../config')
const merge = require('./merge')
const store = require('./store')
const KEY = 'today_menu_sync'
let ready = false
let running = null
let timer = null

const GUEST = 'today_menu_guest'
const enabled = () => !!(CLOUD_ENV && wx.cloud && !wx.getStorageSync(GUEST))
const meta = () => wx.getStorageSync(KEY) || null
const snapshot = () => JSON.parse(JSON.stringify(store.raw()))

async function call(data) {
  if (!ready) { wx.cloud.init({ env: CLOUD_ENV }); ready = true }
  const res = await wx.cloud.callFunction({ name: 'menu', data })
  const out = res.result || { ok: false }
  // 不是这份数据的两位主人：之后只用本机数据，不再请求
  if (out.error === 'guest') wx.setStorageSync(GUEST, true)
  return out
}

function refreshPage() {
  const pages = getCurrentPages()
  const page = pages[pages.length - 1]
  if (page && page.refresh) page.refresh()
}

// 写入本机并记下这次同步到哪了
function keep(next, res) {
  const before = JSON.stringify(store.raw())
  if (!store.receive(next)) return false
  wx.setStorageSync(KEY, { version: res.version, base: res.state })
  if (JSON.stringify(next) !== before) refreshPage()
  return true
}

// 这台手机第一次连上：云端没数据就把本机的传上去，有就以云端为准并带上自己加的菜
async function first() {
  let res = await call({ action: 'sync' })
  if (res.empty) {
    const sent = snapshot()
    res = await call({ action: 'sync', state: merge.trim(sent) })
    // 传的途中本机又改过的内容要保留
    if (res.ok) keep(merge.apply(res.state, merge.diff(sent, snapshot())), res)
  } else if (res.ok) {
    keep(merge.joinState(res.state, snapshot()), res)
  }
}

async function syncOnce() {
  let m = meta()
  if (!m) await first()
  else {
    const sent = snapshot()
    const delta = merge.diff(m.base, sent)
    const res = await call({ action: 'sync', version: m.version, delta: merge.isEmpty(delta) ? null : delta })
    if (res.ok && !res.unchanged) keep(merge.apply(res.state, merge.diff(sent, snapshot())), res)
  }
  // 还有没传上去的改动（比如刚带过来的菜），马上再传一次
  m = meta()
  if (m && !merge.isEmpty(merge.diff(m.base, store.raw()))) schedule()
}

// 同一时间只跑一个；失败（比如断网）保留改动，下次再传
function sync() {
  if (!enabled()) return Promise.resolve()
  if (!running) running = syncOnce().catch(e => console.warn('同步失败', e)).then(() => { running = null })
  return running
}

function schedule() {
  if (!enabled()) return
  clearTimeout(timer)
  timer = setTimeout(sync, 800)
}

module.exports = { enabled, sync, schedule }
