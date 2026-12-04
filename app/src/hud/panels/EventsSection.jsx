// app/src/hud/panels/EventsSection.jsx — the VISIT lens's live events (Ticketmaster via CHI ATLAS): a collapsible
// section with a search box, category chips and day groups (each collapsible, five rows then "show more"). A row flies
// to the venue when it is in the map and opens the event's card there; outside the map the card opens on its own.
import { useEffect, useMemo, useState } from 'react'
import { RiArrowDownSLine, RiSearchLine, RiCloseLine, RiMapPin2Line, RiExternalLinkLine, RiRefreshLine } from 'react-icons/ri'
import { useStore } from '../../state/store.js'
import { poseForPlace } from '../../lib/flight.js'
import { roofHeightAt } from '../../lib/clearance.js'
import './EventsSection.css'
import { useLiveEvents, loadLiveEvents, REFRESH_MS, EVENT_TYPES, BUCKETS, dayBucket, filterEvents, fmtTime, fmtDay, eventSpot } from '../../services/liveEvents.js'

const PAGE = 5

export function openEventOnMap(e) {
  const spot = eventSpot(e)
  if (spot) {
    const top = Math.max(40, roofHeightAt(spot.x, spot.z))
    useStore.getState().startFlight(poseForPlace({ x: spot.x, z: spot.z, top }), e.venue ?? e.name)
  }
  useLiveEvents.getState().openEvent(e)
}

function EventRow({ e }) {
  const t = EVENT_TYPES[e.type] ?? EVENT_TYPES.other, here = !!eventSpot(e), open = useLiveEvents((s) => s.open?.id === e.id)
  const more = (e.dates?.length ?? 1) - 1
  return (
    <button type="button" className={`ev-row${open ? ' on' : ''}`} style={{ '--cat': t.color }} onClick={() => openEventOnMap(e)}
      title={here ? `${e.name} — fly to ${e.venue}` : `${e.name} — ${e.venue ?? 'Chicago'} (outside the map)`}>
      <span className="ev-date" aria-hidden="true"><b>{fmtDay(e.date, { month: 'short' })}</b><i>{fmtDay(e.date, { day: 'numeric' })}</i></span>
      <span className="ev-text">
        <span className="ev-name">{e.name}</span>
        <span className="ev-meta">{fmtTime(e.date, e.allDay)}{e.venue ? ` · ${e.venue}` : ''}{more > 0 ? <em> +{more} more</em> : null}</span>
      </span>
      <span className="ev-go" aria-label={here ? 'Fly there' : 'Outside the map'}>{here ? <RiMapPin2Line /> : <RiExternalLinkLine />}</span>
    </button>
  )
}

function DayGroup({ id, label, rows, openByDefault }) {
  const [isOpen, setOpen] = useState(openByDefault), [shown, setShown] = useState(PAGE)
  return (
    <div className="ev-day">
      <button type="button" className="ev-day-head" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        <span className="hud-label">{label}</span><span className="vp-count">{rows.length}</span>
        <RiArrowDownSLine className="ev-chev" aria-hidden="true" />
      </button>
      {isOpen && (
        <div className="ev-list" id={`ev-${id}`}>
          {rows.slice(0, shown).map((e) => <EventRow key={e.id} e={e} />)}
          {rows.length > shown && <button type="button" className="vp-link ev-more" onClick={() => setShown(shown + PAGE * 2)}>Show {Math.min(rows.length - shown, PAGE * 2)} more</button>}
        </div>
      )}
    </div>
  )
}

export default function EventsSection() {
  const { status, events } = useLiveEvents()
  const [collapsed, setCollapsed] = useState(false), [query, setQuery] = useState(''), [type, setType] = useState('all')
  useEffect(() => { loadLiveEvents(); const id = setInterval(() => loadLiveEvents(), REFRESH_MS); return () => clearInterval(id) }, [])
  const types = useMemo(() => Object.keys(EVENT_TYPES).map((k) => [k, events.filter((e) => e.type === k).length]).filter(([, n]) => n), [events])
  const list = useMemo(() => filterEvents(events, { query, type }), [events, query, type])
  const now = Date.now()
  const groups = BUCKETS.map(([id, label]) => [id, label, list.filter((e) => dayBucket(e.date, now) === id)]).filter(([, , rows]) => rows.length)
  const searching = query.trim() !== '' || type !== 'all'
  return (
    <section className="vp-sec ev-sec">
      <div className="vp-head">
        <button type="button" className="ev-toggle" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <h3 className="hud-label">Events</h3>
          {status === 'live' && <span className="ev-live"><i aria-hidden="true" />Live</span>}
          <RiArrowDownSLine className="ev-chev" aria-hidden="true" />
        </button>
        <span className="vp-count">{status === 'live' ? events.length : ''}</span>
      </div>
      {!collapsed && (
        <>
          {status === 'live' && (
            <>
              <label className="ev-search">
                <RiSearchLine aria-hidden="true" />
                <input type="search" placeholder="Search events, venues…" value={query} aria-label="Search events" onChange={(ev) => setQuery(ev.target.value)}
                  onKeyDown={(ev) => { if (!ev.metaKey && !ev.ctrlKey) ev.stopPropagation(); if (ev.key === 'Escape') { setQuery(''); ev.currentTarget.blur() } }} />
                {query && <button type="button" className="ev-clear" aria-label="Clear search" onClick={() => setQuery('')}><RiCloseLine /></button>}
              </label>
              <div className="ev-types" role="group" aria-label="Event categories">
                <button type="button" className={`ev-type${type === 'all' ? ' on' : ''}`} aria-pressed={type === 'all'} onClick={() => setType('all')}>All</button>
                {types.map(([k, n]) => (
                  <button key={k} type="button" className={`ev-type${type === k ? ' on' : ''}`} style={{ '--cat': EVENT_TYPES[k].color }} aria-pressed={type === k} onClick={() => setType(type === k ? 'all' : k)}>
                    {EVENT_TYPES[k].label} <span>{n}</span>
                  </button>
                ))}
              </div>
              {groups.length
                ? groups.map(([id, label, rows], i) => <DayGroup key={`${id}:${searching}`} id={id} label={label} rows={rows} openByDefault={searching || i < 2} />)
                : <p className="ev-note">No events match “{query}”.</p>}
            </>
          )}
          {(status === 'loading' || status === 'idle') && <div className="ev-skel" aria-label="Loading live events">{[0, 1, 2].map((i) => <span key={i} />)}</div>}
          {status === 'offline' && (
            <p className="ev-note">Live events are unavailable right now. <button type="button" className="vp-link" onClick={() => loadLiveEvents({ force: true })}><RiRefreshLine aria-hidden="true" /> Try again</button></p>
          )}
        </>
      )}
    </section>
  )
}
