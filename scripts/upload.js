#!/usr/bin/env node
// 上传成微信后台的“开发版本”。设体验版、提审、发布都在公众平台手动操作
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { normalizeKey, releaseInfo } = require('./release-lib')

async function main() {
  const env = process.env
  const info = releaseInfo({ tag: env.RELEASE_TAG, sha: env.RELEASE_SHA, appid: env.WECHAT_MINIAPP_APPID, robot: env.WECHAT_MINIAPP_ROBOT })
  const key = normalizeKey(env.WECHAT_MINIAPP_PRIVATE_KEY)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wx-key-'))
  try {
    const privateKeyPath = path.join(dir, 'upload.key')
    fs.writeFileSync(privateKeyPath, key, { mode: 0o600 })
    const ci = require('miniprogram-ci')
    const project = new ci.Project({
      appid: info.appid,
      type: 'miniProgram',
      projectPath: path.resolve(__dirname, '..'),
      privateKeyPath,
      ignores: ['node_modules/**/*']
    })
    await ci.upload({
      project,
      version: info.version,
      desc: info.desc,
      robot: info.robot,
      setting: { es6: true, minifyJS: true, minifyWXML: true, minifyWXSS: true, autoPrefixWXSS: true }
    })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  const text = `已上传 ${info.version}，备注：${info.desc}`
  console.log(text)
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text + '\n')
}

main().then(() => process.exit(0), e => { console.error(e.message || e); process.exit(1) })
