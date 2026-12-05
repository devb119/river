import { useId, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { day, integer, number, tone } from '../domain/format'
import { orderSessions, type Player, type Session } from '../domain/model'
import { Button, Empty, Panel } from './components'
import './recentSessionsTable.css'

const recentLimit = 10

export default function RecentSessionsTable({ sessions, players }: { sessions: Session[]; players: Player[] }) {
  const [showAll, setShowAll] = useState(false)
  const tableId = useId()
  const navigate = useNavigate()
  const newestFirst = useMemo(() => orderSessions(sessions).reverse(), [sessions])
  const visible = showAll ? newestFirst : newestFirst.slice(0, recentLimit)
  const count = integer(newestFirst.length)
  const description = showAll ? 'Full session history' : 'Last 10 recorded sessions'

  return <Panel title="Recent Sessions" subtitle={description} className="recent-sessions-panel"
    action={newestFirst.length > recentLimit && <Button aria-controls={tableId} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
      {showAll ? 'Last 10' : 'Show all'}
    </Button>}>
    {visible.length ? <>
      <div id={tableId} className="table-scroll recent-sessions-scroll" tabIndex={0} role="region" aria-label="Recent session results">
        <table className="recent-sessions-table" aria-label="Player results by session">
          <thead><tr><th scope="col">Date</th>{players.map(player => <th key={player.id} scope="col">{player.name}</th>)}</tr></thead>
          <tbody>{visible.map(session => {
            const href = '/sessions/' + session.id
            const date = day(session.date)
            return <tr key={session.id} onClick={event => {
              if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              if (!(event.target as HTMLElement).closest('a')) navigate(href)
            }}>
              <th scope="row"><Link to={href} aria-label={'View session on ' + date}><time dateTime={session.date}>{date}</time></Link></th>
              {players.map(player => {
                const result = Object.hasOwn(session.results, player.id) ? session.results[player.id] : null
                return <td key={player.id} className={tone(result)}
                  title={result === null ? undefined : player.name + ' · ' + date + ' · ' + String(result)}>
                  {result === null ? null : number(result)}
                </td>
              })}
            </tr>
          })}</tbody>
        </table>
      </div>
      <p className="recent-sessions-count muted" role="status">
        {visible.length === newestFirst.length ? 'Showing all ' + count : 'Showing ' + integer(visible.length) + ' of ' + count}
        {newestFirst.length === 1 ? ' session' : ' sessions'}
      </p>
    </> : <Empty title="No sessions recorded yet" text="Recorded results will appear here when available."/>}
  </Panel>
}
