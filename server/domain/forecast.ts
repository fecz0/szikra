import type { Invoice, Reading, SupplyPoint } from './types.ts'

export interface ConsumptionForecast {
  /** A következő hónap becsült villamosenergia-fogyasztása, kWh. */
  kwh: number
  /** A becsült bruttó számlaösszeg, Ft. */
  amountHuf: number
}

/** Ehhez a számításhoz legalább ennyi korábbi hónap fogyasztási adata kell. */
export const MIN_FORECAST_MONTHS = 3

/** Kumulált mérőállásokból havi fogyasztás: a hónap utolsó állása - az előző állás. */
function monthlyConsumption(readings: Reading[]): { month: string, value: number }[] {
  const sorted = [...readings].sort((a, b) => a.date.localeCompare(b.date))
  return sorted.slice(1).map((r, i) => ({ month: r.date.slice(0, 7), value: r.value - sorted[i]!.value }))
}

/**
 * Következő havi fogyasztás-előrejelzés a meglévő (mock SAP) mérőállásokból és számlákból.
 * Csak a villamosenergia-fogyasztó helyeket használja: a termelő helyek „fogyasztása” nem
 * összeadható a fogyasztással, a gáz pedig m³-ben van. A becslés az utolsó három hónap
 * átlaga; a várható összeget a számlák bruttó Ft/kWh egységára adja. Külső hívást nem tesz.
 */
export function forecastConsumption(supplyPoints: SupplyPoint[], readings: Reading[], invoices: Invoice[]): ConsumptionForecast | null {
  const sites = supplyPoints.filter(s => s.type === 'villany' && s.direction !== 'termeles')
  if (!sites.length) return null
  const siteIds = new Set(sites.map(s => s.id))

  // Partner szinten összevont havi fogyasztás (kWh) a fogyasztó helyekről.
  const consumptionByMonth = new Map<string, number>()
  for (const site of sites) {
    for (const { month, value } of monthlyConsumption(readings.filter(r => r.supplyPointId === site.id))) {
      if (value > 0) consumptionByMonth.set(month, (consumptionByMonth.get(month) ?? 0) + value)
    }
  }
  const months = [...consumptionByMonth.keys()].sort()
  if (months.length < MIN_FORECAST_MONTHS) return null
  const recent = months.slice(-MIN_FORECAST_MONTHS)
  const kwh = Math.round(recent.reduce((sum, month) => sum + consumptionByMonth.get(month)!, 0) / recent.length)

  // Bruttó Ft/kWh a fogyasztó helyekhez tartozó, mérőadattal rendelkező számlákból.
  const billedByMonth = new Map<string, { kwh: number, huf: number }>()
  for (const invoice of invoices) {
    if (!invoice.supplyPointId || !siteIds.has(invoice.supplyPointId)) continue
    if (invoice.usage?.unit !== 'kWh' || invoice.usage.total <= 0) continue
    const month = invoice.usage.periodFrom.slice(0, 7)
    const current = billedByMonth.get(month) ?? { kwh: 0, huf: 0 }
    current.kwh += invoice.usage.total
    current.huf += invoice.amountHuf
    billedByMonth.set(month, current)
  }
  // Az előrejelzés hónapjaihoz tartozó számlák az elsők; ha ott nincs, a legutóbbi elszámolt hónapok.
  const pricedMonths = recent.filter(month => billedByMonth.has(month))
  const priceMonths = pricedMonths.length ? pricedMonths : [...billedByMonth.keys()].sort().slice(-MIN_FORECAST_MONTHS)
  const billed = priceMonths.reduce((sum, month) => {
    const entry = billedByMonth.get(month)!
    return { kwh: sum.kwh + entry.kwh, huf: sum.huf + entry.huf }
  }, { kwh: 0, huf: 0 })
  if (billed.kwh <= 0) return null

  return { kwh, amountHuf: Math.round(kwh * (billed.huf / billed.kwh)) }
}
