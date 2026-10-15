import { useState } from 'react'
import { cn, initials } from '@/lib/utils'

export function Avatar({ name, email, photoURL, className }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const showPhoto = photoURL && failedSrc !== photoURL

  return (
    <span
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-foreground',
        className,
      )}
    >
      {showPhoto ? (
        <img
          src={photoURL}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover outline outline-1 -outline-offset-1 outline-white/10"
          onError={() => setFailedSrc(photoURL)}
        />
      ) : (
        <span aria-hidden="true">{initials(name, email)}</span>
      )}
    </span>
  )
}
