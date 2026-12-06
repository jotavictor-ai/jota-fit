import { execFileSync } from 'node:child_process'
import { describe, expect, test } from 'vitest'
import {
  addDays,
  daysBetween,
  daysInMonth,
  lastDayOfMonth,
  shiftMonth,
  formatDayMonth,
  formatMonth,
  formatShortDate,
  isDateKey,
  shortDay,
  isoWeekKey,
  localDateKey,
  relativeDay,
  weekDays,
  weekdayIndex,
} from './dates.js'

const FORTALEZA = 'America/Fortaleza'

describe('data local YYYY-MM-DD (America/Fortaleza, sem bug de UTC)', () => {
  test('21h30 em Fortaleza ainda é o mesmo dia, mesmo já sendo o dia seguinte em UTC', () => {
    const lateNight = Date.UTC(2026, 9, 15, 0, 30) // 14/10 21:30 em Fortaleza (UTC-3)
    expect(new Date(lateNight).toISOString().slice(0, 10)).toBe('2026-10-15')
    expect(localDateKey(lateNight, FORTALEZA)).toBe('2026-10-14')
  })

  test('virada da meia-noite local (03:00 UTC)', () => {
    expect(localDateKey(Date.UTC(2026, 9, 15, 2, 59), FORTALEZA)).toBe('2026-10-14')
    expect(localDateKey(Date.UTC(2026, 9, 15, 3, 0), FORTALEZA)).toBe('2026-10-15')
  })

  test('virada do ano local', () => {
    expect(localDateKey(Date.UTC(2027, 0, 1, 2, 0), FORTALEZA)).toBe('2026-12-31')
  })

  test('a data segue a troca de fuso do aparelho com o app aberto', () => {
    // O fuso do processo é global. Este relógio fica isolado dos demais testes.
    const modulo = new URL('./dates.js', import.meta.url).href
    const roteiro = `
      import { localDateKey } from ${JSON.stringify(modulo)}
      const instante = Date.UTC(2026, 11, 7, 3, 30)
      process.env.TZ = 'America/Fortaleza'
      const antes = localDateKey(instante)
      process.env.TZ = 'America/Manaus'
      console.log(JSON.stringify([antes, localDateKey(instante)]))
    `
    const resultado = execFileSync(process.execPath, ['--input-type=module', '-e', roteiro], { encoding: 'utf8' })
    expect(JSON.parse(resultado)).toEqual(['2026-12-07', '2026-12-06'])
  })

  test('valida a data', () => {
    expect(isDateKey('2026-10-15')).toBe(true)
    expect(isDateKey('2026-02-30')).toBe(false)
    expect(isDateKey('15/10/2026')).toBe(false)
    expect(isDateKey(null)).toBe(false)
  })
})

describe('calendário', () => {
  test('somar dias atravessa mês e ano', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(daysBetween('2026-10-01', '2026-10-15')).toBe(14)
  })

  test('semana de segunda a domingo', () => {
    expect(weekdayIndex('2026-10-12')).toBe(0)
    expect(weekdayIndex('2026-10-18')).toBe(6)
    expect(weekDays('2026-10-15')).toEqual(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'])
  })

  test('mês: quantos dias, último dia e andar de mês em mês', () => {
    expect(daysInMonth('2026-10')).toBe(31)
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(lastDayOfMonth('2026-09')).toBe('2026-09-30')
    expect(shiftMonth('2026-10', -1)).toBe('2026-09')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-10', -12)).toBe('2025-10')
  })

  test('semana ISO 8601, inclusive nas viradas de ano', () => {
    expect(isoWeekKey('2026-10-15')).toBe('2026-W42')
    expect(isoWeekKey('2026-10-12')).toBe('2026-W42')
    expect(isoWeekKey('2026-10-18')).toBe('2026-W42')
    expect(isoWeekKey('2026-10-19')).toBe('2026-W43')
    expect(isoWeekKey('2026-12-31')).toBe('2026-W53')
    expect(isoWeekKey('2027-01-03')).toBe('2026-W53')
    expect(isoWeekKey('2027-01-04')).toBe('2027-W01')
    expect(isoWeekKey('2024-12-30')).toBe('2025-W01')
  })
})

describe('texto em pt-BR', () => {
  test('datas curtas e mês', () => {
    expect(formatShortDate('2026-10-15')).toBe('qui, 15 de out')
    expect(formatDayMonth('2026-10-08')).toBe('8 de out')
    expect(formatMonth('2026-10')).toBe('Outubro de 2026')
  })

  test('hoje, ontem, anteontem', () => {
    expect(relativeDay('2026-10-15', '2026-10-15')).toBe('hoje')
    expect(relativeDay('2026-10-14', '2026-10-15')).toBe('ontem')
    expect(relativeDay('2026-10-13', '2026-10-15')).toBe('anteontem')
    expect(relativeDay('2026-10-08', '2026-10-15')).toBe('qui, 8 de out')
    expect(shortDay('2026-10-14', '2026-10-15')).toBe('ontem')
    expect(shortDay('2026-10-08', '2026-10-15')).toBe('8 de out')
  })
})
