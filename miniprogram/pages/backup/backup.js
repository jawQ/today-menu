const core = require('../../utils/core')
const store = require('../../utils/store')
const cloud = require('../../utils/cloud')
const tip = title => wx.showToast({ title, icon: 'none' })

Page({
  data: { out: '', text: '' },
  onShow() { this.refresh() },

  refresh() {
    const s = store.get()
    this.setData({ out: JSON.stringify({ version: 1, dishes: s.dishes, history: s.history, settings: s.settings }) })
  },

  copy() {
    wx.setClipboardData({ data: this.data.out, fail: () => tip('复制不了，请长按文字全选复制') })
  },

  type(e) { this.setData({ text: e.detail.value }) },

  restore() {
    const next = core.parseBackup(this.data.text)
    if (!next) { tip('这段文字不是完整的备份'); return }
    wx.showModal({
      title: '用备份替换现在的数据？',
      content: '备份里有 ' + next.dishes.length + ' 道菜、' + next.history.length + ' 条记录。' + (cloud.enabled() ? '另一台手机也会看到替换后的内容。' : ''),
      confirmText: '替换',
      success: r => {
        if (!r.confirm || !store.replace(next)) return
        this.setData({ text: '' })
        this.refresh()
        tip('已恢复')
      }
    })
  }
})
