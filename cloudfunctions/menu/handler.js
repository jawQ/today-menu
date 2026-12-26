// 只有一份数据，由最先连上的两台手机共用；之后的人（比如收到转发的朋友）读不到也改不了
const { apply, trim } = require('./merge')

const ID = 'shared'
const MAX_MEMBERS = 2
const valid = s => !!s && Array.isArray(s.dishes) && Array.isArray(s.history) && !!s.settings && !!s.settings.need
const view = f => ({ ok: true, version: f.version, state: f.state })

async function handle(db, openid, event) {
  if (!openid) return { ok: false }
  const menus = db.collection('menu')
  const exists = (await menus.where({ _id: ID }).limit(1).get()).data.length > 0

  if (!exists) {
    if (!valid(event.state)) return { ok: true, empty: true }
    const f = { version: 1, members: [openid], state: trim(event.state) }
    try {
      await menus.add({ data: Object.assign({ _id: ID }, f) })
      return view(f)
    } catch (e) {
      // 另一台手机刚好先建了，接着按已有数据处理
    }
  }

  return db.runTransaction(async t => {
    const ref = t.collection('menu').doc(ID)
    const f = (await ref.get()).data
    if (f.members.indexOf(openid) < 0) {
      if (f.members.length >= MAX_MEMBERS) return { ok: false, error: 'guest' }
      f.members = f.members.concat(openid)
      await ref.set({ data: { version: f.version, members: f.members, state: f.state } })
    }
    if (!event.delta) return event.version === f.version ? { ok: true, unchanged: true } : view(f)
    const next = { version: f.version + 1, members: f.members, state: trim(apply(f.state, event.delta)) }
    // 用 set 整份替换：update 会把嵌套对象按字段合并，留下旧字段
    await ref.set({ data: next })
    return view(next)
  })
}

module.exports = { handle }
