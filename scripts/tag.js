#!/usr/bin/env node
// 在干净且与 origin/master 一致的 master 上运行，自动打下一个版本标签并推送，由 GitHub 上传
const { execFileSync } = require('node:child_process')
const { nextTag } = require('./release-lib')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

try {
  if (process.argv.length > 2) throw new Error('不用填版本号，直接运行 npm run release')
  if (git('status', '--porcelain')) throw new Error('还有没提交的改动，请先提交')
  const branch = git('branch', '--show-current')
  if (branch !== 'master') throw new Error(`只能在 master 上发版，现在在 ${branch || '游离状态'}`)
  git('fetch', 'origin', 'master', '--tags')
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/master')) throw new Error('本地 master 和 origin/master 不一致，请先拉取或推送')
  const tag = nextTag(git('tag', '--list', 'v*').split('\n'))
  git('tag', '-a', tag, '-m', `release: ${tag}`)
  git('push', 'origin', tag)
  console.log(`已推送 ${tag}，GitHub 会自动检查并上传。`)
} catch (e) {
  console.error(e.stderr || e.message)
  process.exit(1)
}
