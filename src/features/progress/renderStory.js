const WIDTH = 1080
const HEIGHT = 1920
const MARGIN = 88
const INNER = WIDTH - MARGIN * 2
const GOLD = '#f6b631'
const WHITE = '#f6f4f0'
const GRAY = '#adaeb5'
const BODY = '"DM Sans Variable", sans-serif'
const DISPLAY = '"Barlow Condensed", sans-serif'

function font(ctx, size, family = BODY, weight = 600) {
  ctx.font = weight + ' ' + size + 'px ' + family
}

// Os nomes de dias do programa podem ser longos e vir sem espaços.
function titleLines(ctx, title) {
  let lines, size
  for (size = 136; size >= 72; size -= 8) {
    font(ctx, size, DISPLAY, 700)
    lines = []
    let current = ''
    for (const word of title.trim().split(/\s+/u)) {
      const joined = current ? current + ' ' + word : word
      if (ctx.measureText(joined).width <= INNER) {
        current = joined
        continue
      }
      if (current) lines.push(current)
      current = ''
      for (const letter of word) {
        if (ctx.measureText(current + letter).width > INNER && current) {
          lines.push(current)
          current = ''
        }
        current += letter
      }
    }
    if (current) lines.push(current)
    if (lines.length <= 3 || size === 72) break
  }
  if (lines.length > 3) {
    lines = lines.slice(0, 3)
    const last = Array.from(lines[2])
    while (last.length && ctx.measureText(last.join('') + '…').width > INNER) last.pop()
    lines[2] = last.join('').trimEnd() + '…'
  }
  return { lines, size }
}

function rule(ctx, left, right, y) {
  ctx.fillStyle = '#38383e'
  ctx.fillRect(left, y, right - left, 2)
}

function draw(ctx, story, mark) {
  const surface = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  surface.addColorStop(0, '#1b1b20')
  surface.addColorStop(0.55, '#101012')
  surface.addColorStop(1, '#0c0c0e')
  ctx.fillStyle = surface
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.textBaseline = 'middle'
  if (mark) ctx.drawImage(mark, MARGIN, 170, 108, 108)
  ctx.fillStyle = WHITE
  font(ctx, 70, DISPLAY, 700)
  ctx.fillText('Jota Fit', mark ? MARGIN + 130 : MARGIN, 224)
  rule(ctx, MARGIN, WIDTH - MARGIN, 326)

  const { lines, size } = titleLines(ctx, story.title)
  const lineHeight = size * 0.99
  const cardHeight = 255 + story.rows.length * 90
  const contentHeight = 70 + lines.length * lineHeight + 72 + cardHeight
  const top = 383 + Math.max(0, (1170 - contentHeight) / 2)
  ctx.fillStyle = GOLD
  font(ctx, 42)
  ctx.fillText(story.label, MARGIN, top + 23)
  ctx.fillStyle = WHITE
  font(ctx, size, DISPLAY, 700)
  lines.forEach((line, index) => ctx.fillText(line, MARGIN, top + 68 + lineHeight * (index + 0.5)))

  const cardTop = top + 70 + lines.length * lineHeight + 72
  const left = MARGIN + 48
  const right = WIDTH - left
  ctx.fillStyle = '#1e1e23'
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(MARGIN, cardTop, INNER, cardHeight, 38)
  else ctx.rect(MARGIN, cardTop, INNER, cardHeight)
  ctx.fill()
  ctx.fillStyle = GRAY
  font(ctx, 40)
  ctx.fillText(story.main.label, left, cardTop + 62)
  font(ctx, 158, DISPLAY, 700)
  const width = ctx.measureText(story.main.value).width
  if (width > right - left) font(ctx, Math.floor(158 * (right - left) / width), DISPLAY, 700)
  ctx.fillStyle = GOLD
  ctx.fillText(story.main.value, left, cardTop + 159)
  story.rows.forEach((row, index) => {
    const rowTop = cardTop + 228 + index * 90
    rule(ctx, left, right, rowTop)
    ctx.fillStyle = GRAY
    font(ctx, 40, BODY, 500)
    ctx.fillText(row.label, left, rowTop + 48)
    ctx.fillStyle = WHITE
    font(ctx, 51, DISPLAY, 600)
    ctx.textAlign = 'right'
    ctx.fillText(row.value, right, rowTop + 48, (right - left) * 0.58)
    ctx.textAlign = 'left'
  })

  if (story.date) {
    rule(ctx, MARGIN, WIDTH - MARGIN, 1612)
    ctx.fillStyle = GRAY
    font(ctx, 42, BODY, 500)
    ctx.fillText(story.date, MARGIN, 1682)
  }
}

export async function renderStory(story) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível')
  const mark = new Image()
  mark.src = '/icons/pwa-192.png'
  const [logo] = await Promise.all([
    mark.decode().then(() => mark, () => null),
    document.fonts?.load('700 80px ' + DISPLAY).catch(() => {}),
    document.fonts?.load('600 40px ' + BODY).catch(() => {}),
  ])
  draw(ctx, story, logo)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('A imagem não foi gerada')
  return blob
}
