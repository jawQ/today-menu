const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { nextTag, normalizeKey, releaseInfo } = require('../scripts/release-lib')

const ok = { tag: 'v1.2.3', sha: 'abcdef1'.padEnd(40, '0'), appid: 'wx0123456789abcdef', robot: '2' }
test('版本号从 v1.0.0 开始，之后末位加 1', () => {
  assert.equal(nextTag(['']), 'v1.0.0')
  assert.equal(nextTag(['v1.2.8', 'v1.2.10', 'v1.1.9', 'v2-beta']), 'v1.2.11')
})
test('版本号和备注取自标签', () => {
  assert.deepEqual(releaseInfo(ok), { appid: ok.appid, robot: 2, version: '1.2.3', desc: 'release: v1.2.3 (abcdef1)' })
  assert.equal(releaseInfo({ ...ok, robot: '' }).robot, 1)
})
test('不合格的上传参数直接报错', () => {
  for (const bad of [{ tag: '1.2.3' }, { tag: '' }, { sha: '' }, { appid: 'touristappid' }, { appid: '' }, { robot: '31' }]) {
    assert.throws(() => releaseInfo({ ...ok, ...bad }))
  }
})
test('密钥支持原文、单行和 base64', () => {
  const pem = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' })
  for (const v of [pem, pem.replace(/\n/g, '\r\n'), pem.replace(/\n/g, '\\n'), Buffer.from(pem).toString('base64')]) assert.equal(normalizeKey(v), pem)
  assert.throws(() => normalizeKey(''), /缺少/)
  assert.throws(() => normalizeKey('abc'), /不对/)
})
