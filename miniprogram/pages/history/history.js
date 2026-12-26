const core = require('../../utils/core')
const store = require('../../utils/store')
const cloud = require('../../utils/cloud')
const stats = require('../../utils/stats')
const WEEK = '日一二三四五六'

const label = (date, today) => {
  const p = date.split('-')
  const n = core.dayDiff(date, today)
  if (n === 0) return '今天'
  if (n === 1) return '昨天'
  return +p[1] + '月' + +p[2] + '日 周' + WEEK[new Date(+p[0], +p[1] - 1, +p[2]).getDay()]
}

Page({
  data: { sum: { dishes: 0, days: 0, kinds: 0, streak: 0 }, title: '', week: ['一', '二', '三', '四', '五', '六', '日'], cells: [], top: [], days: [], more: false, picked: '', pickedLabel: '', synced: false },
  limit: 7,

  onShow() { this.refresh(); cloud.sync() },

  refresh() {
    const today = store.today()
    const history = store.get().history
    this.ym = this.ym || today.slice(0, 7)
    const by = {}
    history.forEach(h => { (by[h.date] = by[h.date] || []).push(h) })
    const picked = this.data.picked
    const dates = picked ? (by[picked] ? [picked] : []) : Object.keys(by).sort().reverse()
    const top = stats.top(history, 5)
    this.setData({
      sum: stats.summary(history, today),
      title: this.ym.slice(0, 4) + '年' + +this.ym.slice(5) + '月',
      cells: stats.calendar(history, this.ym, today),
      top: top.map(x => ({ name: x.name, type: x.type, times: x.times, pct: Math.round(x.times / top[0].times * 100) })),
      synced: cloud.enabled(),
      more: dates.length > this.limit,
      pickedLabel: picked ? label(picked, today) : '',
      days: dates.slice(0, this.limit).map(date => ({ date, label: label(date, today), list: by[date] }))
    })
  },

  month(e) { this.ym = stats.nextMonth(this.ym, +e.currentTarget.dataset.d); this.refresh() },
  pickDay(e) {
    const date = e.currentTarget.dataset.date
    if (!date) return
    this.setData({ picked: date })
    this.refresh()
  },
  allDays() { this.setData({ picked: '' }); this.refresh() },
  showMore() { this.limit += 14; this.refresh() },

  remove(e) {
    const { id, name } = e.currentTarget.dataset
    wx.showModal({
      title: '删除这条记录？',
      content: name + '会重新参与推荐。',
      confirmText: '删除',
      confirmColor: '#c8321e',
      success: r => {
        if (!r.confirm) return
        store.update(s => { s.history = s.history.filter(h => h.id !== id) })
        this.refresh()
      }
    })
  },

  goBackup() { wx.navigateTo({ url: '/pages/backup/backup' }) }
})
