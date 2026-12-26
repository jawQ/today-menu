#!/usr/bin/env node
// 上传前的静态检查：JS 语法、JSON、页面文件和图标是否齐全
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const app = path.join(root, 'miniprogram')
const errors = []
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { errors.push(`${path.relative(root, f)}: ${e.message}`); return null } }

for (const f of fs.readdirSync(app, { recursive: true })) {
  const p = path.join(app, f)
  if (f.endsWith('.json')) json(p)
  if (f.endsWith('.js')) {
    try { execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' }) } catch (e) { errors.push(String(e.stderr)) }
  }
}
const own = path.join(root, 'project.config.json')
json(fs.existsSync(own) ? own : path.join(root, 'project.config.example.json'))

const fnDir = path.join(root, 'cloudfunctions', 'menu')
for (const f of fs.readdirSync(fnDir)) {
  if (f.endsWith('.js')) { try { execFileSync(process.execPath, ['--check', path.join(fnDir, f)], { stdio: 'pipe' }) } catch (e) { errors.push(String(e.stderr)) } }
}
const shared = f => fs.readFileSync(path.join(root, f), 'utf8')
if (shared('miniprogram/utils/merge.js') !== shared('cloudfunctions/menu/merge.js')) errors.push('cloudfunctions/menu/merge.js 要和 miniprogram/utils/merge.js 保持一致')

const conf = json(path.join(app, 'app.json'))
const theme = json(path.join(app, 'theme.json'))
const need = f => { if (!fs.existsSync(path.join(app, f))) errors.push(`缺少文件 ${f}`) }
if (conf && theme) {
  conf.pages.forEach(p => ['.js', '.json', '.wxml', '.wxss'].forEach(x => need(p + x)))
  conf.tabBar.list.forEach(t => {
    if (!conf.pages.includes(t.pagePath)) errors.push(`标签页 ${t.pagePath} 不在 pages 里`)
    for (const v of [t.iconPath, t.selectedIconPath]) for (const mode of ['light', 'dark']) {
      const f = v.startsWith('@') ? theme[mode][v.slice(1)] : v
      if (f) need(f); else errors.push(`theme.json 的 ${mode} 缺少 ${v}`)
    }
  })
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
console.log('静态检查通过')
