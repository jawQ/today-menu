// 转发给朋友：菜谱内容直接放在链接里，朋友打开只能看，碰不到任何人的数据
const recipes = require('./recipes')
const presets = require('./presets')
const core = require('./core')

function encode(dish) {
  const p = presets.filter(x => x.name === dish.name)[0]
  const own = dish.steps || dish.note || dish.minutes || !p || p.items !== dish.items || p.type !== dish.type
  if (!own) return 'n=' + encodeURIComponent(dish.name)
  return 'd=' + encodeURIComponent(JSON.stringify([dish.name, dish.type, dish.items || '', dish.note || '', dish.minutes || 0, dish.steps || null]))
}

const unescape = s => { try { return decodeURIComponent(s) } catch (e) { return s } }

// 解析链接参数，不合格返回 null
function decode(query) {
  if (query.n) {
    const name = unescape(query.n)
    const p = presets.filter(x => x.name === name)[0]
    return p && recipes.find(name) ? { name, type: p.type, items: p.items, note: '' } : null
  }
  if (!query.d) return null
  let a = null
  for (const text of [query.d, unescape(query.d)]) {
    try { a = JSON.parse(text); break } catch (e) { /* 换解码方式再试 */ }
  }
  if (!Array.isArray(a) || !core.cleanName(a[0]) || !core.TYPE_NAME[a[1]]) return null
  const d = { name: core.cleanName(a[0]), type: a[1], items: String(a[2] || ''), note: String(a[3] || '') }
  if (a[4] > 0) d.minutes = Math.round(a[4])
  if (Array.isArray(a[5])) d.steps = a[5].slice(0, 30).map(String).filter(Boolean)
  return d
}

module.exports = { encode, decode }
