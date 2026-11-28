import { seatDrawTime, type SeatDraw, type SeatPlayer } from '../domain/seatDraw'
import { imageSource } from '../domain/model'

type Point = { x: number; y: number }
type Artwork = { logo: HTMLImageElement | null; avatars: Map<string, HTMLImageElement> }
export const emptySeatArtwork: Artwork = { logo: null, avatars: new Map() }

async function chartImage(source: string) {
  const img = new Image()
  if (source.startsWith('https://')) img.crossOrigin = 'anonymous'
  img.src = source
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([img.decode(), new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Image timed out')), 2500)
    })])
    return img
  } catch { return null }
  finally { clearTimeout(timeout) }
}

export async function loadSeatArtwork(players: readonly SeatPlayer[], logoUrl: string): Promise<Artwork> {
  const source = imageSource(logoUrl)
  const [logo, avatars] = await Promise.all([
    source ? chartImage(source).then(img => img ?? chartImage('/river.svg')) : chartImage('/river.svg'),
    Promise.all(players.map(async p => {
      const url = imageSource(p.avatar)
      return [p.id, url ? await chartImage(url) : null] as const
    })),
  ])
  return { logo, avatars: new Map(avatars.filter((pair): pair is [string, HTMLImageElement] => !!pair[1])) }
}

export function seatLayout(count: number, compact: boolean) {
  const width = compact ? 500 : 900
  const height = (compact ? 467 : 430) + Math.max(0, count - 11) * (compact ? 27 : 22)
  const cx = width / 2, cy = height / 2 - 5
  const rimX = compact ? 164 : 312
  const rimY = height / 2 - 102
  const points: Point[] = []
  if (count <= 6) {
    for (let index = 0; index < count; index++) {
      const angle = index / count * 2 * Math.PI - Math.PI / 2
      points.push({ x: cx + Math.cos(angle) * (rimX + 28), y: cy + Math.sin(angle) * (rimY + 45) })
    }
  } else {
    const across = !compact && count >= 10 ? 4 : 3
    const right = Math.ceil((count - across * 2) / 2)
    const left = count - across * 2 - right
    const railX = compact ? 140 : 260
    const sideY = rimY + (compact ? 17 : 0)
    for (let i = 0; i < across; i++) {
      points.push({ x: cx - railX + 2 * railX * i / (across - 1), y: cy - rimY - (i === 0 || i === across - 1 ? 24 : 50) })
    }
    for (let i = 0; i < right; i++) {
      points.push({ x: width - (compact ? 62 : 88), y: cy - sideY + (i + 1) * 2 * sideY / (right + 1) })
    }
    for (let i = across - 1; i >= 0; i--) {
      points.push({ x: cx - railX + 2 * railX * i / (across - 1), y: cy + rimY + (i === 0 || i === across - 1 ? 27 : 51) })
    }
    for (let i = left; i > 0; i--) {
      points.push({ x: compact ? 62 : 88, y: cy - sideY + i * 2 * sideY / (left + 1) })
    }
  }
  return { width, height, cx, cy, rimX, rimY, points }
}

const font = 'Arial, sans-serif'
function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, stroke?: string, line = 1) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) { ctx.lineWidth = line; ctx.strokeStyle = stroke; ctx.stroke() }
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toLocaleUpperCase('vi')
}

function avatar(ctx: CanvasRenderingContext2D, p: SeatPlayer, x: number, y: number, radius: number, images: Artwork, highlight = false) {
  ellipse(ctx, x, y, radius, radius, p.color + '33', highlight ? '#f1d298' : p.color, highlight ? 2.8 : 1.5)
  const img = images.avatars.get(p.id)
  if (img) {
    const size = Math.min(img.naturalWidth, img.naturalHeight)
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, radius - 2, 0, 2 * Math.PI)
    ctx.clip()
    ctx.drawImage(img, (img.naturalWidth - size) / 2, (img.naturalHeight - size) / 2, size, size, x - radius, y - radius, radius * 2, radius * 2)
    ctx.restore()
  } else {
    ctx.fillStyle = p.color
    ctx.font = '700 ' + Math.round(radius * .8) + 'px ' + font
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initials(p.name), x, y + 1)
  }
}

export function paintSeatChart(
  ctx: CanvasRenderingContext2D, players: readonly SeatPlayer[], count: number, name: string,
  art: Artwork, compact: boolean, progress: number,
) {
  const { width, height, cx, cy, rimX, rimY, points } = seatLayout(count, compact)
  const background = ctx.createRadialGradient(cx, cy, 30, cx, cy, width * .57)
  background.addColorStop(0, '#10271f')
  background.addColorStop(1, '#101814')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.shadowColor = '#000a'
  ctx.shadowBlur = 26
  ctx.shadowOffsetY = 9
  ellipse(ctx, cx, cy, rimX, rimY, '#392f23', '#b49661', 2)
  ctx.restore()
  ellipse(ctx, cx, cy, rimX - 6, rimY - 6, '#241e19', '#6e5739', 1.4)

  const felt = ctx.createRadialGradient(cx, cy - rimY * .25, 6, cx, cy, rimX)
  felt.addColorStop(0, '#255b43')
  felt.addColorStop(.62, '#193f31')
  felt.addColorStop(1, '#0d2a21')
  ellipse(ctx, cx, cy, rimX - 13, rimY - 13, felt, '#c5a576', 1.3)
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, cy, rimX - 14, rimY - 14, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.strokeStyle = '#b7e5cc0c'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = cx - rimX - height; x < cx + rimX; x += 7) {
    ctx.moveTo(x, cy + rimY)
    ctx.lineTo(x + rimY, cy - rimY)
  }
  ctx.stroke()
  ctx.restore()
  ctx.save()
  ctx.setLineDash([3, 6])
  ellipse(ctx, cx, cy, rimX - 30, rimY - 27, '#0000', '#a9c7aa44', 1.4)
  ctx.restore()

  const mark = compact ? 43 : 47
  if (art.logo) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(cx - mark / 2, cy - 54, mark, mark, 9)
    ctx.clip()
    ctx.drawImage(art.logo, cx - mark / 2, cy - 54, mark, mark)
    ctx.restore()
  } else {
    ctx.fillStyle = '#c4e6d5'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '36px Georgia, serif'
    ctx.fillText('♠', cx, cy - 32)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 ' + (compact ? 30 : 34) + 'px ' + font
  ctx.fillStyle = '#edf9ef'
  ctx.fillText(name, cx, cy + 15, rimX * 1.36)
  ctx.font = '600 ' + (compact ? 14 : 13) + 'px ' + font
  ctx.fillStyle = '#c9b182'
  ctx.fillText('SEATING ARRANGEMENT', cx, cy + 46)

  const visible = progress >= 1 ? players.length : Math.max(0, Math.floor((progress - .22) / .66 * count))
  if (players.length && progress >= .9 && progress < 1) {
    ctx.save()
    ctx.globalAlpha = Math.sin(Math.PI * (progress - .9) / .1) * .68
    ellipse(ctx, cx, cy, rimX + 4, rimY + 4, '#0000', '#f5d69d', 2)
    ctx.restore()
  }
  const radius = compact ? 23 : 24
  points.forEach(({ x, y }, index) => {
    const p = index < visible ? players[index] : null
    if (p) avatar(ctx, p, x, y, radius, art, progress < .9 && index === visible - 1)
    else {
      ctx.save()
      ctx.setLineDash([3, 4])
      ellipse(ctx, x, y, radius, radius, '#172923', '#789184', 1.5)
      ctx.restore()
    }
    ellipse(ctx, x + radius - 2, y - radius + 3, 12, 12, '#d9bd87', '#141c16', 1.7)
    ctx.fillStyle = '#241c14'
    ctx.font = '700 13px ' + font
    ctx.fillText(String(index + 1), x + radius - 2, y - radius + 4, 21)
    ctx.font = '600 ' + (compact ? 20 : 17) + 'px ' + font
    ctx.fillStyle = p ? '#f4f6f0' : '#a4b7a9'
    const nameWidth = compact ? 116 : 158
    const labelX = Math.max(nameWidth / 2 + 3, Math.min(width - nameWidth / 2 - 3, x))
    ctx.fillText(p?.name ?? 'Open', labelX, y + radius + 15, nameWidth)
  })

  if (progress > 0 && progress < .25) {
    ctx.save()
    ctx.globalAlpha = Math.min(1, (0.25 - progress) / .07)
    players.forEach((p, index) => {
      const angle = (index / count + progress * 2.75) * 2 * Math.PI
      avatar(ctx, p, cx + Math.cos(angle) * rimX * .76, cy + Math.sin(angle) * rimY * .68, 15, art)
    })
    ctx.restore()
  }
}

export async function downloadSeatChart(draw: SeatDraw, name: string, logo: string) {
  const { width, height } = seatLayout(draw.players.length, false)
  const canvas = document.createElement('canvas')
  canvas.width = width * 2
  canvas.height = (height + 49) * 2
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('PNG export is unavailable in this browser.')
  ctx.scale(2, 2)
  const artwork = await loadSeatArtwork(draw.players, logo)
  paintSeatChart(ctx, draw.players, draw.players.length, name, artwork, false, 1)
  ctx.fillStyle = '#111b16'
  ctx.fillRect(0, height, width, 49)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#e5cf9d'
  ctx.font = '600 15px ' + font
  ctx.fillText('Drawn ' + seatDrawTime(draw.createdAt), width / 2, height + 24)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value =>
    value ? resolve(value) : reject(Error('Could not create the seating chart.')), 'image/png'))
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'river-seating-' + draw.createdAt.slice(0, 10) + '.png'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
