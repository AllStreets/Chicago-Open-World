// app/src/hud/CinemaMode.jsx — ORBIT is for looking at the city (user, 2026-12-03): every panel, pill and label fades
// away while the camera circles, and the first key press or click brings them back (and is spent doing only that, so
// it doesn't also fly, select or toggle anything). A short line says how to get back.
import { useEffect } from 'react'
import { useStore } from '../state/store.js'

export default function CinemaMode() {
  const on = useStore((s) => s.cameraMode === 'ORBIT')
  useEffect(() => {
    if (!on) return undefined
    document.body.classList.add('cinema')
    const back = (e) => {
      if (e.type === 'keydown' && ['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return // a modifier alone doesn't count
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.()
      useStore.getState().setCameraMode('FLY')
    }
    const wheel = () => useStore.getState().setCameraMode('FLY') // a scroll zooms as usual and brings the HUD back
    window.addEventListener('keydown', back, true)
    window.addEventListener('pointerdown', back, true)
    window.addEventListener('wheel', wheel, { capture: true, passive: true })
    return () => {
      document.body.classList.remove('cinema')
      window.removeEventListener('keydown', back, true)
      window.removeEventListener('pointerdown', back, true)
      window.removeEventListener('wheel', wheel, { capture: true })
    }
  }, [on])
  return on ? <div className="cinema-hint" role="status">Orbiting · press any key or click to bring the controls back</div> : null
}
