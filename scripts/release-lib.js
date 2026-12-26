// 发版用的纯函数
const crypto = require('node:crypto')

const TAG = /^v(\d+)\.(\d+)\.(\d+)$/

function parseTag(tag) {
  const m = TAG.exec(String(tag || '').trim())
  return m ? m.slice(1).map(Number) : null
}

// 最新标签的末位加 1；还没有标签时从 v1.0.0 开始
function nextTag(tags) {
  const all = tags.map(parseTag).filter(Boolean).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
  if (!all.length) return 'v1.0.0'
  const [major, minor, patch] = all[all.length - 1]
  return `v${major}.${minor}.${patch + 1}`
}

// 密钥可以是原文、把换行写成 \n 的单行，或整体 base64
function normalizeKey(raw) {
  let s = String(raw || '').trim()
  if (!s) throw new Error('缺少 WECHAT_MINIAPP_PRIVATE_KEY（小程序代码上传密钥）')
  if (!s.includes('BEGIN')) s = Buffer.from(s, 'base64').toString('utf8').trim()
  s = s.replace(/\r/g, '').replace(/\\n/g, '\n').trim() + '\n'
  try {
    crypto.createPrivateKey(s)
  } catch {
    throw new Error('WECHAT_MINIAPP_PRIVATE_KEY 的内容或编码不对')
  }
  return s
}

function releaseInfo({ tag, sha, appid, robot }) {
  if (!parseTag(tag)) throw new Error(`标签必须是 vX.Y.Z，现在是：${tag || '空'}`)
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('缺少提交 SHA')
  if (!/^wx[0-9a-f]{16}$/.test(appid || '')) throw new Error('AppID 不对，请设置 WECHAT_MINIAPP_APPID（wx 开头，共 18 位）')
  const n = Number(robot || 1)
  if (!Number.isInteger(n) || n < 1 || n > 30) throw new Error('WECHAT_MINIAPP_ROBOT 要在 1 到 30 之间')
  return { appid, robot: n, version: tag.slice(1), desc: `release: ${tag} (${sha.slice(0, 7)})` }
}

module.exports = { nextTag, normalizeKey, parseTag, releaseInfo }
