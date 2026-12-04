// app/src/hud/EventPopup.jsx — a live event's card. In the map it stands beside the venue and follows it as the camera
// moves (a pulsing marker on the spot, flipping sides to stay on screen); outside the map it sits beside the guide
// column. The picture, category, name, the next date (and the others, folded), the venue and address, the price, and
// Tickets. A click elsewhere on the map, or Esc, closes it; clicking another event swaps it.
import { useEffect, useRef, useState } from 'react'
import { RiCloseLine, RiCalendarEventLine, RiMapPin2Line, RiPriceTag3Line, RiTicket2Line, RiFocus3Line, RiArrowDownSLine } from 'react-icons/ri'
import { useLiveEvents, EVENT_TYPES, eventSpot, fmtDay, fmtTime } from '../services/liveEvents.js'
import { openEventOnMap } from './panels/EventsSection.jsx'
import { hudScale } from '../lib/hudScale.js'
import { roofHeightAt } from '../lib/clearance.js'
import { worldScreen } from '../world/PoiPins.jsx'
import './EventPopup.css'

const W = 300, GAP = 22

export default function EventPopup() {
  const e = useLiveEvents((s) => s.open), close = useLiveEvents((s) => s.closeEvent)
  const ref = useRef(null), mark = useRef(null)
  const [allDates, setAllDates] = useState(false)
  useEffect(() => setAllDates(false), [e?.id])
  const spot = e ? eventSpot(e) : null
  // follow the venue every frame (in the map), flipping to stay on screen
  useEffect(() => {
    if (!e || !spot) return undefined
    const y = roofHeightAt(spot.x, spot.z) + 8
    let raf = 0
    const tick = () => {
      const el = ref.current, m = mark.current, s = worldScreen(spot.x, y, spot.z)
      if (el && s) {
        const k = hudScale(window.innerWidth, window.innerHeight), vw = window.innerWidth / k, vh = window.innerHeight / k
        const x = s.sx / k, yy = s.sy / k, h = el.offsetHeight || 260
        const right = x + GAP + W < vw - 8
        const left = Math.max(8, right ? x + GAP : x - GAP - W)
        const top = Math.min(vh - h - 8, Math.max(8, yy - h * 0.4))
        el.style.transform = `translate(${Math.round(Math.min(vw - W - 8, left))}px, ${Math.round(top)}px)`
        el.style.opacity = s.visible ? '1' : '0.4'
        if (m) { m.style.transform = `translate(${Math.round(x)}px, ${Math.round(yy)}px)`; m.style.opacity = s.visible ? '1' : '0' }
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [e, spot?.x, spot?.z]) // eslint-disable-line react-hooks/exhaustive-deps
  // dismiss: Esc, or a press on the map (not on the card, and not in the guide panel — its rows swap the card)
  useEffect(() => {
    if (!e) return undefined
    const key = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); close() } }
    const down = (ev) => { if (!ref.current?.contains(ev.target) && !ev.target.closest?.('.context-panel')) close() }
    window.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', down, true)
    return () => { window.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down, true) }
  }, [e, close])
  if (!e) return null
  const t = EVENT_TYPES[e.type] ?? EVENT_TYPES.other
  const dates = e.dates ?? [e.date]
  const sameDay = dates.filter((d) => fmtDay(d) === fmtDay(e.date))
  const kind = [t.label, e.genre && e.genre.toLowerCase() !== t.label.toLowerCase() ? e.genre : null].filter(Boolean).join(' · ')
  return (
    <>
      {spot && <span ref={mark} className="ev-marker" style={{ '--cat': t.color }} aria-hidden="true"><i /></span>}
      <div ref={ref} className={`event-popup${spot ? '' : ' docked'}`} role="dialog" aria-label={e.name} style={{ '--cat': t.color, width: W }}>
        <div className={`ep-hero${e.image ? '' : ' plain'}`} style={e.image ? { backgroundImage: `url("${e.image}")` } : undefined}>
          {!e.image && <span className="ep-bigdate" aria-hidden="true"><b>{fmtDay(e.date, { month: 'short' })}</b><i>{fmtDay(e.date, { day: 'numeric' })}</i></span>}
          <span className="ep-kind">{kind}</span>
          <button type="button" className="ep-close" aria-label="Close" onClick={close}><RiCloseLine /></button>
        </div>
        <div className="ep-body">
          <span className="ep-name">{e.name}</span>
          <p className="ep-line"><RiCalendarEventLine aria-hidden="true" />
            <span>{fmtDay(e.date, { weekday: 'long', month: 'long', day: 'numeric' })} · {fmtTime(e.date, e.allDay)}
              {dates.length > 1 && (
                <button type="button" className="ep-more" aria-expanded={allDates} onClick={() => setAllDates(!allDates)}>
                  {sameDay.length > 1 && sameDay.length === dates.length ? `${dates.length} times that day` : `${dates.length - 1} more date${dates.length > 2 ? 's' : ''}`} <RiArrowDownSLine aria-hidden="true" />
                </button>
              )}
            </span>
          </p>
          {allDates && (
            <div className="ep-dates">
              {dates.map((d) => <span key={d}>{sameDay.length === dates.length ? fmtTime(d) : `${fmtDay(d, { month: 'short', day: 'numeric' })} · ${fmtTime(d)}`}</span>)}
            </div>
          )}
          {e.venue && (
            <p className="ep-line"><RiMapPin2Line aria-hidden="true" />
              <span>{e.venue}{e.address ? <em>{e.address}</em> : null}{!spot && <em className="ep-away">{e.lat != null ? 'Outside the map' : 'Location not on the map'}</em>}</span>
            </p>
          )}
          {e.price && <p className="ep-line"><RiPriceTag3Line aria-hidden="true" /><span>{e.price}</span></p>}
          <div className="ep-actions">
            <a className="ep-btn primary" href={e.url} target="_blank" rel="noreferrer"><RiTicket2Line aria-hidden="true" /> Tickets</a>
            {spot && <button type="button" className="ep-btn" onClick={() => openEventOnMap(e)}><RiFocus3Line aria-hidden="true" /> Fly there</button>}
          </div>
          <span className="ep-src">Live · Ticketmaster</span>
        </div>
      </div>
    </>
  )
}
