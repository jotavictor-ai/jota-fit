import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Link2, Link2Off, Trash2 } from 'lucide-react'
import { MuscleThumb } from '@/components/BodyMap'
import { Chip } from '@/components/Chip'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BLOCK_META, TRAINING_BLOCKS } from '@/lib/program/blocks'
import { LIMITS, REST_CHOICES, isJoinedWithNext, videoProblem } from '@/lib/program/model'

function Fields({ item, joined, isFirst, isLast, onUpdate, onMove, onToggleJoin, onRemove }) {
  const noteId = useId()
  const videoId = useId()
  const [videoError, setVideoError] = useState(null)
  const tracking = item.ex.tracking
  const usesReps = tracking === 'reps' || tracking === 'weight_reps'
  // Cardio e tempos longos em minutos; isometria em segundos.
  const minutes = tracking === 'duration' && (item.ex.group === 'Cardio' || (item.durationSec ?? 0) >= 300)

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Stepper label="Séries" value={item.sets} min={LIMITS.sets[0]} max={LIMITS.sets[1]} onChange={(sets) => onUpdate({ sets })} />
        {usesReps && (
          <Stepper
            label="Carga"
            value={item.loadKg ?? null}
            optional
            decimal
            step={2.5}
            max={LIMITS.loadKg[1]}
            suffix="kg"
            onChange={(loadKg) => onUpdate({ loadKg })}
          />
        )}
        {tracking === 'duration' &&
          (minutes ? (
            <Stepper
              label="Tempo"
              value={Math.round((item.durationSec ?? 60) / 60)}
              min={1}
              max={180}
              suffix="min"
              onChange={(value) => onUpdate({ durationSec: value * 60 })}
            />
          ) : (
            <Stepper
              label="Tempo"
              value={item.durationSec ?? 30}
              min={LIMITS.durationSec[0]}
              max={600}
              step={5}
              suffix="s"
              onChange={(durationSec) => onUpdate({ durationSec })}
            />
          ))}
        {tracking === 'distance' && (
          <Stepper
            label="Distância"
            value={item.distanceM ?? 1000}
            min={LIMITS.distanceM[0]}
            max={LIMITS.distanceM[1]}
            step={100}
            suffix="m"
            onChange={(distanceM) => onUpdate({ distanceM })}
          />
        )}
      </div>

      {usesReps && (
        <fieldset className="mt-4">
          <legend className="sr-only">Repetições</legend>
          <div className="grid grid-cols-2 gap-3">
            <Stepper
              label="Reps mínimas"
              value={item.repMin}
              min={LIMITS.reps[0]}
              max={LIMITS.reps[1]}
              onChange={(repMin) => onUpdate({ repMin, repMax: Math.max(repMin, item.repMax ?? repMin) })}
            />
            <Stepper
              label="Reps máximas"
              value={item.repMax}
              min={LIMITS.reps[0]}
              max={LIMITS.reps[1]}
              onChange={(repMax) => onUpdate({ repMax, repMin: Math.min(repMax, item.repMin ?? repMax) })}
            />
          </div>
        </fieldset>
      )}

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-secondary-foreground">Descanso entre séries</legend>
        <div className="jf-scroll-x -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
          <Chip pressed={!item.restSec} onClick={() => onUpdate({ restSec: 0 })}>
            Sem
          </Chip>
          {REST_CHOICES.map((seconds) => (
            <Chip key={seconds} pressed={item.restSec === seconds} onClick={() => onUpdate({ restSec: seconds })}>
              <span className="jf-num text-base">{seconds}</span> s
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-secondary-foreground">
          Bloco do treino <span className="font-normal text-muted-foreground">(opcional)</span>
        </legend>
        <div className="jf-scroll-x -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
          <Chip pressed={!item.block} onClick={() => onUpdate({ block: null })}>
            Sem bloco
          </Chip>
          {TRAINING_BLOCKS.map((id) => (
            <Chip key={id} pressed={item.block === id} onClick={() => onUpdate({ block: id })}>
              {BLOCK_META[id].label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <label htmlFor={noteId} className="mt-5 block text-sm font-medium text-secondary-foreground">
        Observação <span className="font-normal text-muted-foreground">(aparece na lista do dia)</span>
      </label>
      <Input
        id={noteId}
        className="mt-2"
        maxLength={LIMITS.note}
        autoCapitalize="sentences"
        placeholder="Ex.: descer em 3 segundos"
        value={item.note ?? ''}
        onChange={(event) => onUpdate({ note: event.target.value })}
      />

      <label htmlFor={videoId} className="mt-5 block text-sm font-medium text-secondary-foreground">
        Link de vídeo <span className="font-normal text-muted-foreground">(YouTube ou Instagram)</span>
      </label>
      <Input
        id={videoId}
        className="mt-2"
        type="url"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="youtu.be/..."
        value={item.videoUrl ?? ''}
        aria-invalid={Boolean(videoError)}
        aria-describedby={videoError ? `${videoId}-erro` : undefined}
        onChange={(event) => {
          onUpdate({ videoUrl: event.target.value })
          if (videoError) setVideoError(videoProblem(event.target.value))
        }}
        onBlur={(event) => setVideoError(videoProblem(event.target.value))}
      />
      {videoError && (
        <div className="mt-2">
          <ErrorLine id={`${videoId}-erro`}>{videoError}</ErrorLine>
        </div>
      )}

      <div className="mt-6 grid gap-2">
        <Button variant="secondary" aria-pressed={joined} disabled={isLast && !joined} onClick={onToggleJoin}>
          {joined ? <Link2Off /> : <Link2 />}
          {joined ? 'Separar do próximo' : 'Juntar com o próximo (bi-set)'}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={isFirst} onClick={() => onMove(-1)}>
            <ArrowUp />
            Subir
          </Button>
          <Button variant="secondary" disabled={isLast} onClick={() => onMove(1)}>
            <ArrowDown />
            Descer
          </Button>
        </div>
        <Button variant="danger" onClick={onRemove}>
          <Trash2 />
          Tirar do dia
        </Button>
      </div>
    </>
  )
}

// Folha de um exercício do dia: tudo o que o personal prescreve, aplicado na hora no rascunho.
export function ItemSheet({ open, items, index, dayName, onUpdate, onMove, onToggleJoin, onRemove, onClose }) {
  const item = items?.[index]
  const visible = open && Boolean(item)
  return (
    <Sheet
      open={visible}
      onClose={onClose}
      title={item?.ex.name ?? ''}
      subtitle={item ? `${dayName} · ${item.ex.group} · ${item.ex.equipment}` : null}
      media={item && <MuscleThumb view={item.ex.view} focus={item.ex.focus} primary={item.ex.primary} secondary={item.ex.secondary} size={52} className="mt-3" />}
      footer={
        <Button className="mb-1 w-full" size="lg" onClick={onClose}>
          Pronto
        </Button>
      }
    >
      {item && (
        <Fields
          key={item.id}
          item={item}
          joined={isJoinedWithNext(items, index)}
          isFirst={index === 0}
          isLast={index === items.length - 1}
          onUpdate={onUpdate}
          onMove={onMove}
          onToggleJoin={onToggleJoin}
          onRemove={onRemove}
        />
      )}
    </Sheet>
  )
}
