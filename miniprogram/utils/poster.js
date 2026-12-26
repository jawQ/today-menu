// 把一道菜画成长图，不用正式发布也能发给朋友
const W = 750

function wrap(ctx, text, width) {
  const lines = []
  let line = ''
  Array.from(text).forEach(ch => {
    if (line && ctx.measureText(line + ch).width > width) { lines.push(line); line = ch } else line += ch
  })
  if (line) lines.push(line)
  return lines
}

const load = (canvas, src) => new Promise(done => {
  const img = canvas.createImage()
  img.onload = () => done(img)
  img.onerror = () => done(null)
  img.src = src
})

const COLORS = { meat: '#ffe1d8', veg: '#ddf1df', soup: '#ffefc2', staple: '#f3e2d0' }

async function draw(canvas, r) {
  const ctx = canvas.getContext('2d')
  const font = (size, bold) => { ctx.font = (bold ? 'bold ' : '') + size + 'px sans-serif' }
  font(30)
  const ing = wrap(ctx, r.ingredients.map(i => i.name).join('、') || '未填写', W - 112)
  const steps = r.steps.map(s => wrap(ctx, s.text, W - 260))
  const heights = steps.map(l => Math.max(150, 60 + l.length * 46))
  const height = 640 + ing.length * 46 + 90 + heights.reduce((a, b) => a + b + 20, 0) + 120
  // 超长菜谱缩小画布，避免超过画布尺寸上限
  const scale = Math.min(1, 4000 / height)
  canvas.width = W * scale
  canvas.height = height * scale
  ctx.scale(scale, scale)
  const text = (t, x, y, size, color, bold) => { font(size, bold); ctx.fillStyle = color; ctx.fillText(t, x, y) }
  const circle = (x, y, rad, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill() }

  ctx.fillStyle = '#fff7f1'
  ctx.fillRect(0, 0, W, height)
  ctx.fillStyle = COLORS[r.type]
  ctx.fillRect(0, 0, W, 460)
  const size = 380
  const left = (W - size) / 2
  circle(W / 2, 230, size / 2, '#e9edf0')
  circle(W / 2, 230, size / 2 - 14, r.art.base === 'plate' ? '#ffffff' : '#ffd98a')
  for (const p of r.art.pieces) {
    const img = await load(canvas, '/images/i/' + p.s + '.png')
    if (!img) continue
    const w = p.w * size / 100
    ctx.save()
    ctx.translate(left + p.x * size / 100 + w / 2, 40 + p.y * size / 100 + w / 2)
    ctx.rotate(p.r * Math.PI / 180)
    ctx.drawImage(img, -w / 2, -w / 2, w, w)
    ctx.restore()
  }
  text(r.name, 56, 550, 56, '#2a1f1a', true)
  text(r.meta, 56, 600, 28, '#7d6f66')
  let y = 670
  ing.forEach(l => { text(l, 56, y, 30, '#2a1f1a'); y += 46 })
  y += 40
  text('做法', 56, y, 36, '#2a1f1a', true)
  y += 30
  for (let i = 0; i < steps.length; i++) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(32, y, W - 64, heights[i])
    const img = await load(canvas, '/images/a/' + r.steps[i].action + '.png')
    if (img) ctx.drawImage(img, 56, y + 20, 110, 110)
    text('第 ' + (i + 1) + ' 步', 200, y + 46, 24, '#d63a17', true)
    steps[i].forEach((l, j) => text(l, 200, y + 92 + j * 46, 30, '#2a1f1a'))
    y += heights[i] + 20
  }
  text('来自「今日菜谱」', 56, y + 60, 26, '#7d6f66')
}

module.exports = { draw, wrap }
