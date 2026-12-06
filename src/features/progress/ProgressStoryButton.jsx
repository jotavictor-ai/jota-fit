import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Share2 } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { shareableFile } from '@/lib/share'
import { renderStory } from './renderStory'

function StorySheet({ story, title, onClose }) {
  const [image, setImage] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [sharing, setSharing] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    let url
    renderStory(story).then((blob) => {
      if (!active) return
      url = URL.createObjectURL(blob)
      setImage({ url, file: shareableFile(blob, story.filename) })
    }).catch(() => { if (active) setFailed(true) })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [story, attempt])

  async function share() {
    setNotice('')
    setSharing(true)
    try {
      await navigator.share({ files: [image.file] })
    } catch (error) {
      if (error?.name !== 'AbortError') setNotice('O compartilhamento não abriu. Você pode baixar a imagem.')
    } finally {
      setSharing(false)
    }
  }

  const alt = [story.label, story.title, story.date, ...[story.main, ...story.rows].map((row) => row.label + ', ' + row.value)].filter(Boolean).join('. ')
  return (
    <Sheet open title={title} onClose={onClose}
      footer={image && (
        <div className="grid gap-2">
          {notice && <p role="status" className="text-sm text-secondary-foreground">{notice}</p>}
          {image.file && <Button onClick={share} disabled={sharing}><Share2 />Compartilhar imagem</Button>}
          <Button asChild variant={image.file ? 'secondary' : 'default'}>
            <a href={image.url} download={story.filename}><Download />Baixar imagem</a>
          </Button>
        </div>
      )}>
      {image ? (
        <img src={image.url} width="1080" height="1920" alt={alt} className="mx-auto block h-auto max-h-[53dvh] w-auto max-w-full rounded-2xl shadow-lg" />
      ) : failed ? (
        <ErrorBlock message="Não foi possível gerar a imagem." onRetry={() => { setFailed(false); setAttempt((n) => n + 1) }} />
      ) : <LoadingLine>Preparando a imagem</LoadingLine>}
    </Sheet>
  )
}

export function ProgressStoryButton({ makeStory, label, children, className }) {
  const [story, setStory] = useState(null)
  const trigger = useRef(null)
  return (
    <>
      <Button ref={trigger} variant="secondary" size="sm" className={className} aria-label={label} aria-haspopup="dialog" onClick={() => setStory(makeStory())}>
        <Share2 aria-hidden="true" />{children ?? label}
      </Button>
      {story && createPortal(<StorySheet story={story} title={label} onClose={() => {
        setStory(null)
        requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
      }} />, document.body)}
    </>
  )
}
