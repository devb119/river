import { describe, expect, it, vi } from 'vitest'
import { readSeatState, seatDrawText, shuffleSeats, type SeatPlayer } from './seatDraw'

const players = Array.from({ length: 11 }, (_, index): SeatPlayer => ({
  id: 'player-' + index, name: index === 0 ? 'Đức Anh' : 'Player ' + index, color: '#85ccab', avatar: '',
}))

describe('seat draws', () => {
  it('assigns every player exactly once for the full roster and smaller groups', () => {
    for (const group of [players, players.slice(0, 4), players.slice(0, 2)]) {
      const drawn = shuffleSeats(group)
      expect(drawn.map(p => p.id).sort()).toEqual(group.map(p => p.id).sort())
      expect(drawn[0]).not.toBe(group.find(p => p.id === drawn[0].id))
    }
  })

  it('rejects the leftover uint32 value before drawing from three possible positions', () => {
    const random = vi.fn().mockReturnValueOnce(0xffffffff).mockReturnValueOnce(1).mockReturnValueOnce(0)
    expect(shuffleSeats(players.slice(0, 3), random).map(p => p.id)).toEqual(['player-2', 'player-0', 'player-1'])
    expect(random).toHaveBeenCalledTimes(3)
  })

  it('reopens the saved draw in its original order and rejects duplicate seats', () => {
    const draw = { createdAt: '2026-11-28T04:30:00.000Z', players: players.slice(0, 3) }
    expect(readSeatState(JSON.stringify({ selected: [], draw }))).toEqual({ selected: [], draw })
    expect(readSeatState(JSON.stringify({ selected: [], draw: { ...draw, players: [players[0], players[0]] } }))).toEqual({ selected: [], draw: null })
    expect(readSeatState('{ malformed')).toEqual({ selected: null, draw: null })
  })

  it('formats consecutive seat numbers and Vietnamese names for sharing', () => {
    const text = seatDrawText('The River', { createdAt: '2026-11-28T04:30:00.000Z', players: players.slice(0, 2) })
    expect(text).toContain('THE RIVER — SEATING ARRANGEMENT\n\nSeat 1: Đức Anh\nSeat 2: Player 1\n\nDrawn ')
    expect(text).toContain('2026')
  })
})
