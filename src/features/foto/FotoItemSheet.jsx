import { useId, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { NumberField } from '@/components/NumberField'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_NOME_ITEM } from '@/lib/foto/config'
import { criarRascunhoItem, recalcularPorGramas, validarRascunhoItem } from '@/lib/foto/itens'

const VAZIO = {
  nome: '',
  gramas: 100,
  kcal: 0,
  proteina: 0,
  carboidrato: 0,
  gordura: 0,
}

function FotoItemForm({ item, mode, onSave, onRemove }) {
  const formId = useId()
  const [form, setForm] = useState(() => (item ? { ...item } : { ...VAZIO }))
  const [macrosManuais, setMacrosManuais] = useState(mode === 'add')
  const [erro, setErro] = useState(null)

  function handleGramasChange(valor) {
    setErro(null)
    if (valor == null) {
      setForm((prev) => ({ ...prev, gramas: null }))
      return
    }
    if (!macrosManuais && form.base?.gramas > 0) {
      setForm((prev) => recalcularPorGramas(prev, valor))
    } else {
      setForm((prev) => ({ ...prev, gramas: valor }))
    }
  }

  function handleMacroChange(campo, valor) {
    setErro(null)
    setMacrosManuais(true)
    setForm((prev) => ({ ...prev, [campo]: valor }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    const problema = validarRascunhoItem(form)
    if (problema) {
      setErro(problema)
      return
    }
    const salvo = criarRascunhoItem({
      ...form,
      id: item?.id,
      confianca: item?.confianca ?? null,
    })
    onSave(salvo)
  }

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor={`${formId}-nome`} className="block text-sm font-medium text-secondary-foreground">
          Nome do alimento
        </label>
        <Input
          id={`${formId}-nome`}
          value={form.nome}
          maxLength={MAX_NOME_ITEM}
          placeholder="Ex.: Arroz branco cozido"
          autoCapitalize="sentences"
          onChange={(event) => {
            setErro(null)
            setForm((prev) => ({ ...prev, nome: event.target.value }))
          }}
          className="mt-2"
        />
      </div>

      <NumberField
        id={`${formId}-gramas`}
        label="Porção em gramas"
        value={form.gramas}
        onChange={handleGramasChange}
        suffix="g"
        placeholder="150"
        maxLength={4}
        hint={
          mode === 'edit' && !macrosManuais && form.base?.gramas > 0
            ? 'Ao mudar os gramas, calorias e macros ajustam na mesma proporção.'
            : 'Edite os valores abaixo se quiser corrigir a estimativa.'
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <NumberField
          id={`${formId}-kcal`}
          label="Calorias"
          value={form.kcal}
          onChange={(v) => handleMacroChange('kcal', v)}
          suffix="kcal"
          placeholder="0"
          maxLength={4}
        />
        <NumberField
          id={`${formId}-proteina`}
          label="Proteína"
          value={form.proteina}
          onChange={(v) => handleMacroChange('proteina', v)}
          suffix="g"
          decimal
          placeholder="0"
          maxLength={6}
        />
        <NumberField
          id={`${formId}-carbo`}
          label="Carboidrato"
          value={form.carboidrato}
          onChange={(v) => handleMacroChange('carboidrato', v)}
          suffix="g"
          decimal
          placeholder="0"
          maxLength={6}
        />
        <NumberField
          id={`${formId}-gordura`}
          label="Gordura"
          value={form.gordura}
          onChange={(v) => handleMacroChange('gordura', v)}
          suffix="g"
          decimal
          placeholder="0"
          maxLength={6}
        />
      </div>

      <ErrorLine>{erro}</ErrorLine>

      <div className="flex gap-2 pb-1 pt-1">
        {mode === 'edit' && onRemove && (
          <Button
            type="button"
            variant="danger"
            size="lg"
            className="h-14"
            aria-label={`Remover ${form.nome || 'alimento'}`}
            onClick={() => onRemove(item.id)}
          >
            <Trash2 />
          </Button>
        )}
        <Button type="submit" size="lg" className="h-14 flex-1 text-base">
          {mode === 'edit' ? 'Salvar ajustes' : 'Adicionar à refeição'}
        </Button>
      </div>
    </form>
  )
}

export function FotoItemSheet({ target, onClose, onSave, onRemove }) {
  const mode = target?.mode ?? 'edit'
  const title = mode === 'edit' ? 'Editar item' : 'Adicionar alimento'
  const subtitle = mode === 'edit' ? 'Ajuste a porção ou os macros estimados' : 'Inclua um item que não apareceu na análise'

  return (
    <Sheet open={Boolean(target)} onClose={onClose} title={title} subtitle={subtitle}>
      {target && (
        <FotoItemForm
          key={target.item?.id ?? 'novo'}
          item={target.item ?? null}
          mode={mode}
          onSave={onSave}
          onRemove={onRemove}
        />
      )}
    </Sheet>
  )
}
