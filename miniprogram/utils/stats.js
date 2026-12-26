// 做菜统计，纯函数
const core = require('./core')

const shift = (day, n) => {
  const p = day.split('-')
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10)
}

// 连续有记录的天数；今天还没记时从昨天起算
function streak(history, today) {
  const has = {}
  history.forEach(h => { has[h.date] = true })
  let d = has[today] ? today : shift(today, -1)
  let n = 0
  while (has[d]) { n++; d = shift(d, -1) }
  return n
}

function top(history, n) {
  const m = {}
  history.forEach(h => {
    const x = m[h.name] || (m[h.name] = { name: h.name, type: h.type, times: 0, last: '' })
    x.times++
    if (h.date > x.last) { x.last = h.date; x.type = h.type }
  })
  return Object.keys(m).map(k => m[k]).sort((a, b) => b.times - a.times || (a.last < b.last ? 1 : -1)).slice(0, n)
}

function summary(history, today) {
  const month = history.filter(h => h.date.slice(0, 7) === today.slice(0, 7))
  const days = {}
  month.forEach(h => { days[h.date] = true })
  return { dishes: month.length, days: Object.keys(days).length, kinds: top(month, 1e9).length, streak: streak(history, today) }
}

// 月历格子，周一开头；ym 形如 2027-01
function calendar(history, ym, today) {
  const y = +ym.slice(0, 4)
  const m = +ym.slice(5)
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const by = {}
  history.forEach(h => { (by[h.date] = by[h.date] || []).push(h.type) })
  const cells = []
  for (let i = 0; i < lead; i++) cells.push({ k: 'b' + i, n: '' })
  for (let d = 1; d <= len; d++) {
    const date = ym + '-' + (d < 10 ? '0' + d : d)
    cells.push({ k: date, date, n: d, dots: (by[date] || []).slice(0, 3).map((t, i) => ({ i, t })), today: date === today })
  }
  return cells
}

const nextMonth = (ym, n) => shift(ym + '-15', n * 30).slice(0, 7)

module.exports = { streak, top, summary, calendar, nextMonth }
