import { describe, expect, it } from 'vitest'
import { buildChain, buildSolarPark } from '../../server/domain/demo-data'
import { MIN_FORECAST_MONTHS, forecastConsumption } from '../../server/domain/forecast'

describe('fogyasztási előrejelzés', () => {
  const chain = buildChain('T-LANC', 'Teszt lánc', 3)

  it('12 havi mérőállásból pozitív kWh-t és várható összeget ad', () => {
    const f = forecastConsumption(chain.supplyPoints, chain.readings, chain.invoices)
    expect(f).not.toBeNull()
    expect(f!.kwh).toBeGreaterThan(0)
    expect(f!.amountHuf).toBeGreaterThan(0)
  })

  it('három hónapnál kevesebb adatnál nincs előrejelzés', () => {
    // a 2025-10-31 bázis + két hónap = két fogyasztási hónap
    const short = chain.readings.filter(r => r.date <= '2025-12-31')
    expect(short.length).toBeGreaterThan(0)
    expect(forecastConsumption(chain.supplyPoints, short, chain.invoices)).toBeNull()
    expect(MIN_FORECAST_MONTHS).toBe(3)
  })

  it('termelőhely adataiból nem számol fogyasztást', () => {
    const solar = buildSolarPark('T-NAP', 'Teszt park')
    expect(forecastConsumption(solar.supplyPoints, solar.readings, [])).toBeNull()
  })

  it('a becslés az utolsó három hónap átlaga', () => {
    const f = forecastConsumption(chain.supplyPoints, chain.readings, chain.invoices)!
    const siteIds = new Set(chain.supplyPoints.filter(s => s.type === 'villany' && s.direction !== 'termeles').map(s => s.id))
    const byMonth = new Map<string, number>()
    for (const siteId of siteIds) {
      const rs = chain.readings.filter(r => r.supplyPointId === siteId).sort((a, b) => a.date.localeCompare(b.date))
      for (let i = 1; i < rs.length; i++) {
        const month = rs[i]!.date.slice(0, 7)
        byMonth.set(month, (byMonth.get(month) ?? 0) + (rs[i]!.value - rs[i - 1]!.value))
      }
    }
    const recent = [...byMonth.keys()].sort().slice(-MIN_FORECAST_MONTHS)
    const expected = Math.round(recent.reduce((s, m) => s + byMonth.get(m)!, 0) / MIN_FORECAST_MONTHS)
    expect(f.kwh).toBe(expected)
  })
})
