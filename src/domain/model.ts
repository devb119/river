export interface Player {
  id: string
  name: string
  nickname: string
  avatar: string
  color: string
  notes: string
  observations: Record<string, string>
}

export interface Session {
  id: string
  date: string
  order: number
  notes: string
  results: Record<string, number>
  resultNotes?: Record<string, string>
  source?: { pot?: number; check?: string; net?: number; row?: number }
}

export type Preset = 'all' | 'month' | 'previous' | 'quarter' | 'half' | 'year' | 'custom'
export interface DateRange { preset: Preset; from?: string; to?: string }
export interface Settings {
  name: string
  logo: string
  unit: string
  theme: 'dark' | 'light'
  tolerance: number
  range: DateRange
}
export interface Club { version: 1; players: Player[]; sessions: Session[]; settings: Settings }
export const colors = ['#84ddb4','#e4bf7e','#bba4f1','#80b9f4','#ef9eaa','#73c7cc','#f0ad77','#a7cc89','#deb5e8','#c1d0f0','#d4c19d']
export const defaultSettings: Settings = { name: 'The River', logo: '', unit: '', theme: 'dark', tolerance: 0.0001, range: {preset:'all'} }
export const emptyClub: Club = { version: 1, players: [], sessions: [], settings: defaultSettings }
export const createPlayer = (name: string, index: number, id: string = crypto.randomUUID()): Player => ({
  id, name, nickname: '', avatar: '', color: colors[index % colors.length], notes: '', observations: {},
})
export const orderSessions = (sessions: Session[]) => [...sessions].sort((a,b) => a.date.localeCompare(b.date) || a.order-b.order || a.id.localeCompare(b.id))
export const playerKey = (name:string) => name.trim().normalize('NFC').toLocaleLowerCase('vi')
export const searchKey = (name:string) => playerKey(name).normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/g,'d')
export const isISO = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0,10) === value
}
export const imageSource = (url:string) => /^(https:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(url) ? url : undefined

