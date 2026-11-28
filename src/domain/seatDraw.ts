import type { Player } from './model'

export const seatStorageKey = 'river-seat-draw-v1'
export type SeatPlayer = Pick<Player, 'id' | 'name' | 'avatar' | 'color'>
export type SeatDraw = { createdAt: string; players: SeatPlayer[] }
export type SeatState = { selected: string[] | null; draw: SeatDraw | null }
export const emptySeatState: SeatState = { selected: null, draw: null }

const seatPlayer = ({ id, name, avatar, color }: SeatPlayer): SeatPlayer => ({ id, name, avatar, color })

export function shuffleSeats(
  players: readonly SeatPlayer[],
  randomWord = () => crypto.getRandomValues(new Uint32Array(1))[0],
): SeatPlayer[] {
  const result = players.map(seatPlayer)
  const range = 2 ** 32
  for (let index = result.length - 1; index > 0; index--) {
    const count = index + 1
    const ceiling = range - range % count
    let word: number
    // Rejection sampling removes modulo bias when count does not divide 2^32.
    do { word = randomWord() } while (word >= ceiling)
    const other = word % count
    ;[result[index], result[other]] = [result[other], result[index]]
  }
  return result
}

function isSeatPlayer(value: unknown): value is SeatPlayer {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<SeatPlayer>
  return typeof p.id === 'string' && !!p.id && typeof p.name === 'string' && !!p.name.trim()
    && typeof p.avatar === 'string' && typeof p.color === 'string' && /^#[a-f0-9]{6}$/i.test(p.color)
}

export function readSeatState(raw: string | null): SeatState {
  if (!raw) return emptySeatState
  try {
    const parsed = JSON.parse(raw) as Partial<SeatState> | null
    const selected = Array.isArray(parsed?.selected) && parsed.selected.every(id => typeof id === 'string')
      ? [...new Set(parsed.selected)] : null
    const draw = parsed?.draw
    if (!draw || typeof draw.createdAt !== 'string' || !Number.isFinite(Date.parse(draw.createdAt))
      || !Array.isArray(draw.players) || draw.players.length < 2 || !draw.players.every(isSeatPlayer)
      || new Set(draw.players.map(p => p.id)).size !== draw.players.length) return { selected, draw: null }
    return { selected, draw: { createdAt: draw.createdAt, players: draw.players.map(seatPlayer) } }
  } catch {
    return emptySeatState
  }
}

const dateTime = new Intl.DateTimeFormat('en-AU', {
  day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
})
export const seatDrawTime = (createdAt: string) => dateTime.format(new Date(createdAt))

export function seatDrawText(name: string, draw: SeatDraw) {
  return [
    name.toLocaleUpperCase('vi') + ' — SEATING ARRANGEMENT',
    '',
    ...draw.players.map((player, index) => 'Seat ' + (index + 1) + ': ' + player.name),
    '',
    'Drawn ' + seatDrawTime(draw.createdAt),
  ].join('\n')
}
