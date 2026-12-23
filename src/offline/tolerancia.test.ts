import { describe, expect, it } from 'vitest'
import { horasToleranciaOffline, TOLERANCIA_OFFLINE_PADRAO } from './tolerancia'

const inst = (v: unknown) => ({ configuracoes: { tolerancia_offline_horas: v } }) as never

describe('horasToleranciaOffline', () => {
  it('usa 72 h quando não está configurada', () => {
    expect(horasToleranciaOffline(null)).toBe(TOLERANCIA_OFFLINE_PADRAO)
    expect(horasToleranciaOffline(inst(undefined))).toBe(72)
    expect(horasToleranciaOffline(inst('abc'))).toBe(72)
  })
  it('respeita o valor configurado, arredondado', () => {
    expect(horasToleranciaOffline(inst(24))).toBe(24)
    expect(horasToleranciaOffline(inst('48.6'))).toBe(49)
  })
  it('limita entre 1 h e 7 dias', () => {
    expect(horasToleranciaOffline(inst(0))).toBe(1)
    expect(horasToleranciaOffline(inst(-5))).toBe(1)
    expect(horasToleranciaOffline(inst(1000))).toBe(168)
  })
})
