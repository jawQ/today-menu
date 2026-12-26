const core = require('../../utils/core')
const store = require('../../utils/store')
const cloud = require('../../utils/cloud')
const view = require('../../utils/view')

Page({
  data: { q: '', type: 'all', list: [], total: 0, seeds: 0, filters: [] },

  onShow() { this.refresh(); cloud.sync() },

  refresh() {
    const s = store.get()
    const day = store.today()
    const q = this.data.q.trim()
    const type = this.data.type
    const list = s.dishes
      .filter(d => (type === 'all' || d.type === type) && (!q || d.name.indexOf(q) >= 0 || (d.items || '').indexOf(q) >= 0))
      .map(d => Object.assign(view.card(d), { ago: core.agoText(core.daysSince(s, d, day)) }))
      .reverse()
    const count = k => s.dishes.filter(d => d.type === k).length
    this.setData({
      list,
      total: s.dishes.length,
      seeds: s.dishes.filter(d => d.seed).length,
      filters: [{ key: 'all', name: '全部', n: s.dishes.length }].concat(core.TYPES.map(t => ({ key: t.key, name: t.name, n: count(t.key) })))
    })
  },

  search(e) { this.setData({ q: e.detail.value }); this.refresh() },
  filter(e) { this.setData({ type: e.currentTarget.dataset.k }); this.refresh() },
  clearSeeds() {
    wx.showModal({
      title: '清空示例菜？',
      content: '只删没改过的 ' + this.data.seeds + ' 道示例菜，你自己加的和改过的都会保留。',
      confirmText: '清空',
      confirmColor: '#c8321e',
      success: r => { if (r.confirm) { store.clearSeeds(); this.refresh() } }
    })
  },
  add() { wx.navigateTo({ url: '/pages/edit/edit' }) },
  quick() { wx.navigateTo({ url: '/pages/quick/quick' }) },
  open(e) { wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id }) }
})
