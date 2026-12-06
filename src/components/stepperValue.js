// O teclado entrega texto. Os botões de aumentar e diminuir já entregam um número.
export function stepperValue(input, { min, max, decimal, optional }) {
  const text = String(input ?? '').trim()
  const number = typeof input === 'number' ? input : Number(decimal ? text.replace(',', '.') : text.replace(/[.,]/g, ''))
  if (!text || !Number.isFinite(number) || (optional && number <= min)) return optional ? null : min
  const rounded = decimal ? Math.round(number * 100) / 100 : Math.round(number)
  return Math.min(max, Math.max(min, rounded))
}
