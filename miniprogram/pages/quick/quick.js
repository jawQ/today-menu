const core = require('../../utils/core')
const store = require('../../utils/store')
const presets = require('../../utils/presets')
const tip = title => wx.showToast({ title, icon: 'none' })
const HINT = { meat: '青椒肉丝\n红烧排骨', veg: '蒜蓉西兰花\n酸辣土豆丝', soup: '紫菜蛋花汤\n冬瓜汤', staple: '蛋炒饭\n番茄鸡蛋面' }

Page({
  data: { types: core.TYPES, kind: 'meat', kindName: '荤菜', hint: HINT.meat, text: '', list: [], total: 0 },

  onShow() { this.fresh = this.fresh || []; this.refresh() },

  refresh() {
    const s = store.get()
    const kind = this.data.kind
    this.setData({
      total: s.dishes.length,
      kindName: core.TYPE_NAME[kind],
      hint: HINT[kind],
      list: presets.filter(p => p.type === kind).map(p => ({ name: p.name, on: s.dishes.some(d => d.name === p.name) }))
    })
  },

  type(e) { this.setData({ text: e.detail.value }) },
  pickKind(e) { this.setData({ kind: e.currentTarget.dataset.k }); this.refresh() },

  addText() {
    const names = this.data.text.split('\n').map(core.cleanName).filter(Boolean)
    if (!names.length) { tip('先写几个菜名'); return }
    const n = store.addDishes(names.map(name => ({ name, type: this.data.kind })))
    if (n) this.setData({ text: '' })
    tip(n ? '加入了 ' + n + ' 道' : '这些菜都已经有了')
    this.refresh()
  },

  toggle(e) {
    const name = e.currentTarget.dataset.name
    const have = store.get().dishes.filter(d => d.name === name)[0]
    if (!have) {
      store.addDishes([presets.filter(p => p.name === name)[0]])
      this.fresh.push(name)
    } else if (this.fresh.indexOf(name) >= 0) {
      store.removeDish(have.id)
      this.fresh = this.fresh.filter(x => x !== name)
    } else {
      // 不是这次加的，可能改过食材和备注，不在这里误删
      tip('早就有了，要删请到“菜谱”')
    }
    this.refresh()
  }
})
