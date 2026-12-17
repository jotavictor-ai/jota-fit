import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

const motionQuery = '(prefers-reduced-motion: reduce)'
const prefersStill = () => window.matchMedia(motionQuery).matches
function subscribeMotion(notify) {
  const query = window.matchMedia(motionQuery)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

function mediaPath(path) {
  if (!path) return null
  const relative = path.replace(/^\/?(?:public\/)?/, '')
  if (!relative.includes('/')) return `/media/skills/${relative}`
  return relative.startsWith('media/skills/') ? `/${relative}` : null
}

function VisibleLoop({ loop, poster, name, onError }) {
  const player = useRef(null)
  const [visible, setVisible] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (entry.isIntersecting) setLoaded(true)
    })
    observer.observe(player.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const video = player.current
    if (visible) video.play().catch(() => {})
    else video.pause()
  }, [visible])

  return (
    <video ref={player} src={loaded ? loop : undefined} poster={poster || undefined} muted playsInline loop preload="none"
      controls={visible} aria-label={`Demonstração de ${name}`} onError={onError} className="block aspect-[4/3] w-full object-contain" />
  )
}

// Verifica o cache antes de criar a imagem. Uma skill inédita abre direto com o mapa muscular.
function CachedPoster({ src, name }) {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    let active = true
    window.caches?.match(src).then((response) => {
      if (active && response) setAvailable(true)
    }).catch(() => {})
    return () => { active = false }
  }, [src])
  if (!available) return null
  return <img src={src} alt={`Demonstração de ${name}`} width="720" height="540" onError={() => setAvailable(false)} className="w-full rounded-2xl object-contain" />
}

function SkillLoop({ loop, poster, name, embedded = false }) {
  const reduced = useSyncExternalStore(subscribeMotion, prefersStill, () => true)
  const [failed, setFailed] = useState(false)
  const [posterFailed, setPosterFailed] = useState(false)
  if (failed || (reduced && (!poster || posterFailed))) return null
  const media = reduced ? (
    <img src={poster} alt={`Demonstração de ${name}`} loading="lazy" onError={() => setPosterFailed(true)} className="block aspect-[4/3] w-full object-contain" />
  ) : (
    <VisibleLoop loop={loop} poster={poster} name={name} onError={() => setFailed(true)} />
  )
  if (embedded) {
    return (
      <section aria-label="Demonstração" className="min-w-0">
        <div className="overflow-hidden rounded-2xl bg-background ring-1 ring-white/[0.06]">
          {media}
        </div>
      </section>
    )
  }
  return (
    <section aria-label="Demonstração" className="jf-surface min-w-0 self-start rounded-3xl p-2">
      <h2 className="px-3 pb-3 pt-2 text-[15px] font-semibold">Demonstração</h2>
      <div className="overflow-hidden rounded-2xl bg-background">{media}</div>
    </section>
  )
}

export function MediaSlot({ skill, offline = false, embedded = false }) {
  const loop = mediaPath(skill.media?.loop)
  if (!loop) return null
  const poster = mediaPath(skill.media.poster)
  if (offline) return poster ? <CachedPoster key={poster} src={poster} name={skill.name} /> : null
  return <SkillLoop key={`${skill.id}:${loop}:${poster}`} loop={loop} poster={poster} name={skill.name} embedded={embedded} />
}
