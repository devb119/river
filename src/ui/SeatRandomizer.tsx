import * as Dialog from '@radix-ui/react-dialog'
import { Copy, Download, LockKeyhole, RotateCcw, Shuffle, X } from 'lucide-react'
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion, type MotionValue } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  emptySeatState, readSeatState, seatDrawText, seatDrawTime, seatStorageKey, shuffleSeats,
  type SeatDraw, type SeatPlayer, type SeatState,
} from '../domain/seatDraw'
import { Avatar, Button, Notice } from './components'
import { downloadSeatChart, emptySeatArtwork, loadSeatArtwork, paintSeatChart, seatLayout } from './seatChart'
import './seatRandomizer.css'

function storedSeats() {
  try { return readSeatState(localStorage.getItem(seatStorageKey)) }
  catch { return null }
}

function SeatTable({ players, count, name, logo, progress, assigned }: {
  players: SeatPlayer[]; count: number; name: string; logo: string; progress: MotionValue<number>; assigned: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [compact, setCompact] = useState(() => window.innerWidth < 740)
  const [art, setArt] = useState(emptySeatArtwork)
  const { width, height } = seatLayout(count, compact)
  useLayoutEffect(() => {
    const element = canvas.current!
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 560))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let active = true
    loadSeatArtwork(players, logo).then(result => { if (active) setArt(result) })
    return () => { active = false }
  }, [players, logo])
  const paint = useCallback((value: number) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    paintSeatChart(ctx, players, count, name, art, compact, assigned ? value : 0)
  }, [players, count, name, art, compact, assigned])
  useLayoutEffect(() => { paint(progress.get()) }, [paint, progress])
  useMotionValueEvent(progress, 'change', paint)
  return <canvas ref={canvas} className="seat-table" width={width * 2} height={height * 2}
    style={{ aspectRatio: width + ' / ' + height }} aria-hidden="true"/>
}

function SeatAssignments({ draw }: { draw: SeatDraw }) {
  return <section className="seat-assignments" aria-label="Seating results">
    <header><h3>Seat assignments</h3><time dateTime={draw.createdAt}>Drawn {seatDrawTime(draw.createdAt)}</time></header>
    <ol className="seat-list">
      {draw.players.map((player, index) => <li key={player.id}>
        <span className="seat-list-number" aria-label={'Seat ' + (index + 1)}>{index + 1}</span>
        <Avatar player={player}/><span>{player.name}</span>
      </li>)}
    </ol>
  </section>
}

export default function SeatRandomizer({ players, name, logo }: { players: SeatPlayer[]; name: string; logo: string }) {
  const [state, setState] = useState(() => storedSeats() ?? emptySeatState)
  const [open, setOpen] = useState(false)
  const [animating, setAnimating] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>({ text: '' })
  const [manualCopy, setManualCopy] = useState('')
  const reducedMotion = useReducedMotion()
  const progress = useMotionValue(1)
  const animation = useRef<{ stop: () => void } | null>(null)
  const selected = useMemo(() => {
    if (state.selected === null) return players
    const ids = new Set(state.selected)
    return players.filter(player => ids.has(player.id))
  }, [players, state.selected])
  const draw = state.draw

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== seatStorageKey && event.key !== null)) return
      animation.current?.stop()
      animation.current = null
      progress.set(1)
      setAnimating(false)
      setResetting(false)
      setNotice({ text: '' })
      setManualCopy('')
      setState(readSeatState(event.newValue))
    }
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('storage', sync)
      animation.current?.stop()
    }
  }, [progress])

  function persist(next: SeatState) {
    setState(next)
    try {
      localStorage.setItem(seatStorageKey, JSON.stringify(next))
      setStorageFailed(false)
    } catch { setStorageFailed(true) }
  }

  function changeSelection(ids: string[] | null) {
    const latest = storedSeats()
    if (draw || latest?.draw) {
      if (latest?.draw) setState(latest)
      return
    }
    persist({ ...state, selected: ids })
    setNotice({ text: '' })
  }

  function drawSeats() {
    const latest = storedSeats()
    if (draw || animating || animation.current || selected.length < 2) return
    if (latest?.draw) { setState(latest); return }
    if (!globalThis.crypto?.getRandomValues) {
      setNotice({ text: 'Secure randomness is unavailable in this browser.', error: true })
      return
    }
    const result = { createdAt: new Date().toISOString(), players: shuffleSeats(selected) }
    setNotice({ text: '' })
    if (reducedMotion) {
      persist({ ...state, draw: result })
      return
    }
    progress.set(0)
    setAnimating(true)
    persist({ ...state, draw: result })
    animation.current = animate(progress, 1, {
      duration: 2.55, ease: 'linear',
      onComplete: () => {
        animation.current = null
        setAnimating(false)
      },
    })
  }

  function resetDraw() {
    const latest = storedSeats()
    if (latest?.draw && latest.draw.createdAt !== draw?.createdAt) {
      setState(latest)
    } else {
      persist({ selected: state.selected, draw: null })
    }
    setResetting(false)
    setManualCopy('')
    setNotice({ text: '' })
  }

  async function copyResults() {
    if (!draw) return
    const text = seatDrawText(name, draw)
    try {
      await navigator.clipboard.writeText(text)
      setNotice({ text: 'Seating results copied.' })
      setManualCopy('')
    } catch {
      setManualCopy(text)
      setNotice({ text: 'Clipboard access is unavailable. Select and copy the results below.' })
    }
  }

  async function exportResults() {
    if (!draw) return
    setExporting(true)
    setNotice({ text: '' })
    try { await downloadSeatChart(draw, name, logo); setNotice({ text: 'Seating chart downloaded.' }) }
    catch { setNotice({ text: 'Could not download the seating chart. Try again.', error: true }) }
    finally { setExporting(false) }
  }

  return <Dialog.Root open={open} onOpenChange={value => {
    setOpen(value)
    setResetting(false)
    setNotice({ text: '' })
    setManualCopy('')
  }}>
    <section className="panel seat-widget" aria-labelledby="seat-widget-title">
      <span className="seat-widget-icon" aria-hidden="true"><Shuffle size={21}/></span>
      <div className="seat-widget-copy">
        <h2 id="seat-widget-title">Seat Randomizer</h2>
        <p>{draw ? draw.players.length + ' seats drawn · ' + seatDrawTime(draw.createdAt) : 'Draw table seats from your player roster.'}</p>
      </div>
      <Dialog.Trigger asChild>
        <Button variant={draw ? '' : 'primary'} aria-label={draw ? 'View seating draw' : 'Open Seat Randomizer'}>
          {draw ? <><LockKeyhole size={15}/> View draw</> : 'Open randomizer'}
        </Button>
      </Dialog.Trigger>
    </section>

    <Dialog.Portal>
      <Dialog.Overlay className="modal-overlay"/>
      <Dialog.Content className="panel modal-content seat-modal">
        <header className="seat-modal-header">
          <div><Dialog.Title>Seat Randomizer</Dialog.Title>
            <Dialog.Description className="muted">Draw numbered seats clockwise around the table.</Dialog.Description></div>
          <Dialog.Close asChild><button aria-label="Close seat randomizer" className="icon-button"><X size={20}/></button></Dialog.Close>
        </header>

        <SeatTable players={draw?.players ?? selected} count={draw?.players.length ?? selected.length} name={name} logo={logo}
          progress={progress} assigned={!!draw}/>
        {animating ? <p className="seat-draw-status" role="status"><Shuffle size={17}/> Drawing seats…</p> :
        draw ? <>
          <p className="seat-draw-status" role="status"><LockKeyhole size={16}/> Draw locked</p>
          <div className="seat-result-body">
          <SeatAssignments draw={draw}/>
          {resetting ? <div className="seat-confirm" role="group" aria-label="Confirm new draw">
            <div><strong>Clear this seating arrangement?</strong><p>The locked result will be removed from this browser.</p></div>
            <div className="seat-actions">
              <Button autoFocus onClick={() => setResetting(false)}>Keep draw</Button>
              <Button variant="danger" onClick={resetDraw}>Confirm reset</Button>
            </div>
          </div> : <div className="seat-actions seat-share">
            <Button onClick={() => void copyResults()}><Copy size={16}/> Copy Results</Button>
            <Button onClick={() => void exportResults()} disabled={exporting}><Download size={16}/> {exporting ? 'Preparing PNG…' : 'Download PNG'}</Button>
            <Button className="seat-reset" onClick={() => setResetting(true)} disabled={exporting}><RotateCcw size={16}/> New draw</Button>
          </div>}
          </div>
          {manualCopy && <textarea aria-label="Seating results to copy" className="seat-copy-text" readOnly value={manualCopy}
            onFocus={event => event.currentTarget.select()}/>}
        </> : <section className="seat-roster" aria-label="Choose players">
          <header>
            <div><h3>Choose players</h3><p className="muted">{selected.length} of {players.length} selected</p></div>
            <div className="seat-actions">
              <Button onClick={() => changeSelection(null)} disabled={!players.length || selected.length === players.length}>Select all</Button>
              <Button onClick={() => changeSelection([])} disabled={!selected.length}>Clear all</Button>
            </div>
          </header>
          {players.length ? <div className="seat-player-grid">
            {players.map(player => {
              const checked = selected.some(p => p.id === player.id)
              return <label key={player.id} className="seat-pick check-label">
                <input type="checkbox" checked={checked} aria-label={player.name} onChange={() => changeSelection(
                  checked ? selected.filter(p => p.id !== player.id).map(p => p.id) : [...selected.map(p => p.id), player.id],
                )}/>
                <Avatar player={player}/>
                <span>{player.name}</span>
              </label>
            })}
          </div> : <p className="muted">Players will appear here when the club roster is populated.</p>}
          <div className="seat-draw-footer">
            {selected.length < 2 && <p className="muted">Select at least two players.</p>}
            <Button variant="primary" onClick={drawSeats} disabled={selected.length < 2}><Shuffle size={17}/> Randomize Seats</Button>
          </div>
        </section>}
        <Notice text={notice.text} error={notice.error}/>
        <p className="seat-storage-note muted">{storageFailed ? 'Browser storage is unavailable. Copy or download the result before leaving.' :
          'Draws are saved in this browser. Use Copy Results or Download PNG to share.'}</p>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
