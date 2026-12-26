const core = require('../../utils/core')
const store = require('../../utils/store')
const cloud = require('../../utils/cloud')
const art = require('../../utils/art')
const view = require('../../utils/view')
const presets = require('../../utils/presets')
const ROLL_MS = 900
const artOf = d => art.dishArt(d)

Page({
  data: { phase: 'idle', spinArt: artOf(presets[0]), cards: [], unsure: null, notes: [], done: false, total: 0, gap: 7, shop: [], needs: [], hint: '', max: core.PICKS_MAX, open: false, summary: '' },

  onShow() { this.refresh(); cloud.sync() },
  onHide() { this.stop() },
  onUnload() { this.stop() },

  // 停掉抽菜动画，直接显示结果
  stop() {
    if (!this.timer) return
    clearInterval(this.timer)
    clearTimeout(this.done)
    this.timer = null
    this.refresh()
  },

  refresh() {
    const s = store.get()
    const day = store.today()
    const t = s.today
    const byId = {}
    s.dishes.forEach(d => { byId[d.id] = d })

    // 已确认后即使删了菜，也用确认时存下的名字显示
    const picks = !t ? [] : t.picks.map(p => {
      const d = byId[p.dishId] || { id: p.dishId, name: p.name || '已删除的菜', type: p.type, items: '' }
      return Object.assign(view.card(d), {
        why: p.why, items: d.items,
        ago: t.done ? '今天就吃它' : byId[p.dishId] ? core.agoText(core.daysSince(s, d, day)) : ''
      })
    })

    const names = []
    picks.forEach(p => core.splitItems(p.items).forEach(n => { if (names.indexOf(n) < 0) names.push(n) }))
    const got = (t && t.got) || []

    // 最近一天里还没确认的记录
    const auto = s.history.filter(h => h.auto)
    let unsure = null
    if (auto.length) {
      const date = auto.map(h => h.date).sort().pop()
      const diff = core.dayDiff(date, day)
      unsure = {
        date,
        when: diff === 1 ? '昨天' : +date.slice(5, 7) + '月' + +date.slice(8) + '日',
        names: auto.filter(h => h.date === date).map(h => h.name).join('、')
      }
    }

    const short = core.TYPES.filter(x => {
      const n = s.settings.need[x.key]
      return n && s.dishes.filter(d => d.type === x.key).length < n * s.settings.gap
    }).map(x => x.name + '要' + s.settings.need[x.key] * s.settings.gap + '道')

    this.setData({
      unsure, cards: picks, phase: this.timer ? 'rolling' : picks.length ? 'result' : 'idle', total: s.dishes.length, gap: s.settings.gap,
      notes: t && !t.done ? t.notes : [],
      done: !!(t && t.done),
      shop: names.map(name => ({ name, s: art.spriteOf(name), got: got.indexOf(name) >= 0 })),
      needs: core.TYPES.map(x => ({ key: x.key, name: x.name, n: s.settings.need[x.key] })),
      summary: core.TYPES.filter(x => s.settings.need[x.key]).map(x => s.settings.need[x.key] + '道' + x.name).join('、') + '，隔' + s.settings.gap + '天',
      hint: short.length
        ? '想完全做到 ' + s.settings.gap + ' 天不重复，' + short.join('、') + '。不够时会挑隔得最久的。'
        : '菜够用，可以做到 ' + s.settings.gap + ' 天不重复。'
    })
  },

  open(e) { wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id }) },

  roll() {
    if (this.timer) return
    const day = store.today()
    if (!core.TYPES.some(t => store.get().settings.need[t.key] > 0)) {
      this.setData({ open: true })
      wx.showToast({ title: '先在下面选推荐几道', icon: 'none' })
      return
    }
    store.update(s => {
      const seen = (s.today && s.today.seen) || []
      const r = core.recommend(s, day, seen)
      const ids = r.picks.map(p => p.dishId)
      // 这一轮都看过了就从头再转
      const again = ids.some(id => seen.indexOf(id) >= 0)
      s.today = { date: day, picks: r.picks, notes: r.notes, seen: core.addSeen(again ? [] : seen, r.picks), done: false, got: [] }
    })
    this.spin()
  },

  // 结果已经存好，这里只是放一段抽菜动画
  spin() {
    const dishes = store.get().dishes
    let i = 0
    this.timer = setInterval(() => { this.setData({ spinArt: artOf(dishes[i++ % dishes.length]) }) }, 110)
    this.done = setTimeout(() => this.stop(), ROLL_MS)
    this.setData({ phase: 'rolling', notes: [] })
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light' })
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },

  swapOne(e) {
    const i = +e.currentTarget.dataset.i
    const s0 = store.get()
    if (!s0.today || !s0.today.picks[i]) { this.refresh(); return }
    const p = core.swap(s0, i, store.today())
    if (!p) {
      wx.showToast({ title: '没有别的' + core.TYPE_NAME[s0.today.picks[i].type] + '可换了', icon: 'none' })
      return
    }
    store.update(s => {
      const again = s.today.seen.indexOf(p.dishId) >= 0
      s.today.picks[i] = p
      s.today.seen = core.addSeen(again ? [] : s.today.seen, s.today.picks)
    })
    this.refresh()
  },

  addOne() {
    const s0 = store.get()
    if (!s0.today || s0.today.done) { this.refresh(); return }
    const p = core.addOne(s0, store.today())
    if (!p) { wx.showToast({ title: '没有别的菜可加了', icon: 'none' }); return }
    store.update(s => {
      s.today.picks.push(p)
      s.today.seen = core.addSeen(s.today.seen, [p])
    })
    this.refresh()
  },

  dropOne(e) {
    const i = +e.currentTarget.dataset.i
    const t = store.get().today
    if (!t || t.done || t.picks.length < 2 || !t.picks[i]) { this.refresh(); return }
    store.update(s => { s.today.picks.splice(i, 1) })
    this.refresh()
  },

  confirm() {
    const s0 = store.get()
    if (!s0.today || s0.today.done) { this.refresh(); return }
    store.update(s => {
      s.today.recorded = []
      s.today.picks.forEach(p => {
        const d = s.dishes.filter(x => x.id === p.dishId)[0]
        if (!d) return
        p.name = d.name
        const id = core.record(s, d, s.today.date)
        if (id) s.today.recorded.push(id)
      })
      s.today.done = true
    })
    this.refresh()
  },

  undo() {
    if (!store.get().today) { this.refresh(); return }
    store.update(s => {
      const ids = s.today.recorded || []
      s.history = s.history.filter(h => ids.indexOf(h.id) < 0)
      s.today.picks = s.today.picks.filter(p => s.dishes.some(d => d.id === p.dishId))
      s.today.done = false
      if (!s.today.picks.length) s.today = null
    })
    this.refresh()
  },

  toggleBuy(e) {
    const name = e.currentTarget.dataset.name
    if (!store.get().today) { this.refresh(); return }
    store.update(s => {
      const got = s.today.got || []
      s.today.got = got.indexOf(name) >= 0 ? got.filter(x => x !== name) : got.concat(name)
    })
    this.refresh()
  },

  keepUnsure() {
    store.update(s => { s.history.forEach(h => { delete h.auto }) })
    this.refresh()
  },

  dropUnsure() {
    const date = this.data.unsure.date
    store.update(s => { s.history = s.history.filter(h => !(h.auto && h.date === date)) })
    this.refresh()
  },

  setNeed(e) {
    const k = e.currentTarget.dataset.k
    const d = +e.currentTarget.dataset.d
    store.update(s => { s.settings.need[k] = Math.max(0, Math.min(core.NEED_MAX, s.settings.need[k] + d)) })
    this.refresh()
  },

  setGap(e) {
    const d = +e.currentTarget.dataset.d
    store.update(s => { s.settings.gap = Math.max(core.GAP_MIN, Math.min(core.GAP_MAX, s.settings.gap + d)) })
    this.refresh()
  },

  fold() { this.setData({ open: !this.data.open }) },

  goQuick() { wx.navigateTo({ url: '/pages/quick/quick' }) }
})
