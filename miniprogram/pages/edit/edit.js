const core = require('../../utils/core')
const store = require('../../utils/store')
const view = require('../../utils/view')
const recipes = require('../../utils/recipes')
let seq = 0
const box = t => ({ k: ++seq, t })
const tip = title => wx.showToast({ title, icon: 'none' })

Page({
  data: { id: '', name: '', kind: 'meat', items: '', note: '', minutes: '', steps: [], err: '', types: core.TYPES },

  onLoad(query) {
    const d = query.id && store.get().dishes.filter(x => x.id === query.id)[0]
    if (d) {
      const r = view.recipeOf(d)
      this.setData({ id: d.id, name: d.name, kind: d.type, items: d.items || '', note: d.note || '', minutes: r.minutes ? String(r.minutes) : '', steps: r.steps.map(box) })
    }
    wx.setNavigationBarTitle({ title: d ? '修改菜谱' : '新菜谱' })
  },

  type(e) { this.setData({ [e.currentTarget.dataset.f]: e.detail.value, err: '' }); this.guard(true) },
  pickKind(e) { this.setData({ kind: e.currentTarget.dataset.k }); this.guard(true) },

  typeStep(e) {
    const i = +e.currentTarget.dataset.i
    this.setData({ ['steps[' + i + '].t']: e.detail.value })
    this.guard(true)
  },
  addStep() { this.setData({ steps: this.data.steps.concat(box('')) }); this.guard(true) },
  cut(e) { const i = +e.currentTarget.dataset.i; this.setData({ steps: this.data.steps.filter((x, n) => n !== i) }); this.guard(true) },
  up(e) {
    const i = +e.currentTarget.dataset.i
    const list = this.data.steps.slice()
    list.splice(i - 1, 0, list.splice(i, 1)[0])
    this.setData({ steps: list })
    this.guard(true)
  },

  // 改了还没保存时，返回前先问一句
  guard(on) {
    if (on === this.guarded) return
    this.guarded = on
    if (on && wx.enableAlertBeforeUnload) wx.enableAlertBeforeUnload({ message: '还没保存，确定离开吗？' })
    if (!on && wx.disableAlertBeforeUnload) wx.disableAlertBeforeUnload()
  },
  leave() { this.guard(false); wx.navigateBack() },

  save() {
    const name = core.cleanName(this.data.name)
    if (!name) { this.setData({ err: '先写个菜名' }); return }
    if (store.nameTaken(name, this.data.id)) { this.setData({ err: '已经有这道菜了' }); return }
    const d = { name, type: this.data.kind, items: this.data.items.trim(), note: this.data.note.trim() }
    if (this.data.id) d.id = this.data.id
    // 和示例做法一样就不单独存，省同步流量
    const steps = this.data.steps.map(x => x.t.trim()).filter(Boolean)
    const base = recipes.find(name)
    const minutes = parseInt(this.data.minutes, 10) || 0
    d.steps = base && JSON.stringify(steps) === JSON.stringify(base.steps) ? undefined : steps.length || (base && this.data.id) ? steps : undefined
    d.minutes = base && minutes === base.minutes ? undefined : minutes || undefined
    if (store.saveDish(d)) this.leave()
  },

  remove() {
    wx.showModal({
      title: '删除“' + this.data.name + '”？',
      content: '以后不再推荐它，吃过的记录会保留。',
      confirmText: '删除',
      confirmColor: '#c8321e',
      success: r => {
        if (!r.confirm || !store.removeDish(this.data.id)) return
        this.guard(false)
        // 从详情页进来的，两层一起退回去
        const pages = getCurrentPages()
        const prev = pages[pages.length - 2]
        wx.navigateBack({ delta: prev && /detail/.test(prev.route) ? 2 : 1 })
      }
    })
  }
})
