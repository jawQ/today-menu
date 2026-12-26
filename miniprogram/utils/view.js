// 页面展示用：一道菜的插画、用时和做法（自己没写过就用示例做法）
const art = require('./art')
const recipes = require('./recipes')
const core = require('./core')

function recipeOf(dish) {
  const r = recipes.find(dish.name)
  return {
    steps: dish.steps || (r ? r.steps : []),
    minutes: dish.minutes || (r ? r.minutes : 0)
  }
}

function card(dish) {
  const r = recipeOf(dish)
  return {
    id: dish.id, name: dish.name, type: dish.type, typeName: core.TYPE_NAME[dish.type], art: art.dishArt(dish),
    meta: (r.minutes ? r.minutes + ' 分钟' : '时间未填') + (r.steps.length ? ' · ' + r.steps.length + ' 步' : ' · 还没写做法')
  }
}

module.exports = { recipeOf, card }
