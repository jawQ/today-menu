// 用食材小图拼出菜品插画：按菜名固定摆放，自己新加的菜也有图
const RULES = [
  [/番茄|西红柿/, 'tomato'], [/蛋花|鸡蛋|蛋/, 'egg'], [/青椒|彩椒|尖椒/, 'pepper'], [/辣椒|小米椒|豆瓣/, 'chili'], [/五花|红烧肉/, 'belly'],
  [/鸡翅|鸡腿|鸡翅中/, 'wing'], [/鸡/, 'dice'], [/鱼/, 'fish'], [/虾/, 'shrimp'], [/豆腐/, 'tofu'], [/西兰花|花菜/, 'broccoli'], [/土豆/, 'potato'],
  [/胡萝卜/, 'carrot'], [/茄子/, 'eggplant'], [/黄瓜|青笋|莴笋/, 'cucumber'], [/包菜|卷心菜|白菜|圆白菜/, 'cabbage'], [/菇|菌/, 'mushroom'], [/玉米/, 'corn'],
  [/排骨/, 'rib'], [/木耳/, 'woodear'], [/葱|蒜苗|青蒜|香菜|韭/, 'scallion'], [/蒜/, 'garlic'], [/姜/, 'ginger'], [/花生/, 'peanut'], [/藕/, 'lotus'],
  [/面条|面|粉丝|米线/, 'noodle'], [/米饭|大米|饭/, 'rice'], [/紫菜|海带/, 'seaweed'], [/冬瓜|丝瓜|萝卜|瓜|山药/, 'melon'], [/豆角|四季豆|荷兰豆|毛豆/, 'bean'],
  [/腊肠|香肠|火腿/, 'sausage'], [/咖喱/, 'curry'], [/青菜|生菜|上海青|菠菜|时蔬|空心菜|油菜/, 'leaf'], [/肉|牛|羊|猪|里脊|丸/, 'meat']
]
const MINOR = ['scallion', 'garlic', 'ginger', 'chili', 'peanut']

function spriteOf(word) {
  const r = RULES.filter(x => x[0].test(word))[0]
  return r ? r[1] : ''
}

function spritesIn(words) {
  const out = []
  words.forEach(w => { const s = spriteOf(w); if (s && out.indexOf(s) < 0) out.push(s) })
  return out
}

function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// 返回 { base, pieces }，坐标和尺寸是相对盘子宽度的百分比
function dishArt(dish) {
  const items = String(dish.items || '').split(/[\s,，、;；]+/).filter(Boolean)
  let all = spritesIn(items.length ? items : [dish.name])
  if (!all.length) all = spritesIn([dish.name])
  if (!all.length) all = ['other']
  const major = all.filter(s => MINOR.indexOf(s) < 0).slice(0, 3)
  const minor = all.filter(s => MINOR.indexOf(s) >= 0).slice(0, 2)
  if (!major.length) major.push(minor.shift())
  let h = hash(dish.name)
  const rnd = n => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return h % n }
  const pieces = []
  const turn = rnd(360)
  const count = major.length === 1 ? 5 : major.length === 2 ? 6 : 7
  for (let i = 0; i < count; i++) {
    const center = i === count - 1
    const a = (turn + i * 360 / (count - 1)) * Math.PI / 180
    const size = center ? 40 : 33 + rnd(6)
    pieces.push({ s: major[i % major.length], w: size, x: Math.round(50 + (center ? 0 : 19 * Math.cos(a)) - size / 2), y: Math.round(50 + (center ? 0 : 19 * Math.sin(a)) - size / 2), r: rnd(360) })
  }
  for (let i = 0; i < minor.length * 3; i++) {
    const a = (turn + 37 + i * 61) * Math.PI / 180
    const d = 8 + rnd(20)
    pieces.push({ s: minor[i % minor.length], w: 15, x: Math.round(42 + d * Math.cos(a)), y: Math.round(42 + d * Math.sin(a)), r: rnd(360) })
  }
  const base = dish.type === 'soup' ? 'bowl' : /面/.test(dish.name) ? 'noodle' : 'plate'
  pieces.forEach((p, i) => { p.k = i })
  return { base, pieces }
}

const ACTIONS = [
  [/蒸/, 'steam'], [/炖|煲|焖|小火.*分钟|收汁/, 'stew'], [/焯|煮|烧开|水开|汤|下面条/, 'boil'], [/煎|炸/, 'panfry'], [/炒|爆香|热锅|下锅|翻/, 'stirfry'],
  [/腌|抓匀|码味/, 'marinate'], [/拌|打散|搅/, 'mix'], [/调汁|调成|碗汁|料汁/, 'sauce'], [/切|剁|拍|划/, 'cut'], [/料酒|生抽|老抽|蚝油|香醋|调味|淋/, 'sauce'], [/装盘|出锅|盛|即可|开吃/, 'serve']
]

// 每一步配一张动作图，再点缀这一步提到的食材
function stepArt(text, items) {
  const a = ACTIONS.filter(x => x[0].test(text))[0]
  const words = String(items || '').split(/[\s,，、;；]+/).filter(w => w && (text.indexOf(w) >= 0 || text.indexOf(w.slice(-2)) >= 0))
  return { action: a ? a[1] : 'prep', extra: spritesIn(words).slice(0, 3) }
}

module.exports = { spriteOf, dishArt, stepArt }
