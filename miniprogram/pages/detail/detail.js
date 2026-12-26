const core = require('../../utils/core')
const store = require('../../utils/store')
const art = require('../../utils/art')
const view = require('../../utils/view')
const share = require('../../utils/share')
const poster = require('../../utils/poster')
const tip = title => wx.showToast({ title, icon: 'none' })

Page({
  data: { missing: false, shared: false, name: '', type: 'meat', typeName: '', meta: '', note: '', art: { base: 'plate', pieces: [] }, ingredients: [], steps: [], cooking: false, at: 0 },

  onLoad(query) {
    this.query = query
    this.refresh()
  },
  onShow() { this.refresh() },
  onUnload() { this.awake(false) },

  dish() {
    if (this.query.id) return store.get().dishes.filter(d => d.id === this.query.id)[0] || null
    return share.decode(this.query)
  },

  refresh() {
    if (!this.query) return
    const d = this.dish()
    const shared = !this.query.id
    if (!d) { this.setData({ missing: true, shared }); return }
    const r = view.recipeOf(d)
    const c = view.card(d)
    this.setData({
      missing: false, shared, name: d.name, type: d.type, typeName: c.typeName, meta: c.meta, note: d.note || '', art: c.art,
      ingredients: core.splitItems(d.items).map(name => ({ name, s: art.spriteOf(name) })),
      steps: r.steps.map((text, i) => Object.assign({ n: i + 1, text }, art.stepArt(text, d.items)))
    })
    wx.setNavigationBarTitle({ title: d.name })
  },

  onShareAppMessage() {
    const d = this.dish()
    if (!d) return { title: '今日菜谱', path: '/pages/today/today' }
    return { title: d.name + '的做法', path: '/pages/detail/detail?' + share.encode(d) }
  },

  async poster() {
    if (this.drawing) return
    this.drawing = true
    wx.showLoading({ title: '正在生成', mask: true })
    const fail = () => tip('长图没有生成成功，请重试')
    try {
      const canvas = await new Promise((ok, no) => wx.createSelectorQuery().select('#poster').fields({ node: true }).exec(res => (res[0] && res[0].node ? ok(res[0].node) : no(new Error('no canvas')))))
      await poster.draw(canvas, this.data)
      const file = await new Promise((ok, no) => wx.canvasToTempFilePath({ canvas, success: r => ok(r.tempFilePath), fail: no }))
      wx.hideLoading()
      // 优先直接弹出发送菜单，不支持时打开大图，长按转发
      if (wx.showShareImageMenu) wx.showShareImageMenu({ path: file, fail: e => { if (!/cancel/.test((e && e.errMsg) || '')) wx.previewImage({ urls: [file] }) } })
      else wx.previewImage({ urls: [file] })
    } catch (e) {
      wx.hideLoading()
      fail()
    }
    this.drawing = false
  },

  awake(on) { if (wx.setKeepScreenOn) wx.setKeepScreenOn({ keepScreenOn: on }) },
  cook() { this.setData({ cooking: true, at: 0 }); this.awake(true) },
  stopCook() { this.setData({ cooking: false }); this.awake(false) },
  turn(e) { this.setData({ at: e.detail.current }) },
  prev() { if (this.data.at > 0) this.setData({ at: this.data.at - 1 }) },
  next() {
    if (this.data.at < this.data.steps.length - 1) this.setData({ at: this.data.at + 1 })
    else this.stopCook()
  },

  edit() { wx.navigateTo({ url: '/pages/edit/edit?id=' + this.query.id }) },
  home() { wx.switchTab({ url: '/pages/today/today' }) },

  ate() {
    const d = this.dish()
    if (!d) return
    let added = null
    store.update(s => { added = core.record(s, d, store.today()); return !!added })
    tip(added ? '已记下' : '今天已经记过了')
  }
})
