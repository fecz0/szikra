import { test, expect } from './support/fixtures'
import type { Scenario } from './support/fixtures'

const allScenarios: Scenario[] = [
  'okos-ipari', 'elmaradt-szamla', 'kartya-elutasitva', 'rendezett-szamlak',
  'kereskedelmi-lanc', 'napelempark', 'nagykereskedelem', 'atomeromu',
]

test.describe('előrejelzett fogyasztás', () => {
  test('a dashboardon minden demó ügyfélnél látható az előrejelzés kártya', async ({ page, erp }) => {
    for (const scenario of allScenarios) {
      const s = await erp.seed(scenario, 'admin')
      await erp.login(page, s)
      await expect(page.getByTestId('consumption-forecast-card'), `${scenario}: hiányzó kártya`).toBeVisible()
    }
  })

  test('12 havi mérőállásból következő havi kWh és várható összeg', async ({ page, erp }) => {
    const s = await erp.seed('kereskedelmi-lanc', 'admin')
    await erp.login(page, s)
    const card = page.getByTestId('consumption-forecast-card')
    await expect(card).toBeVisible()
    await expect(card.getByRole('heading', { name: 'Előrejelzett fogyasztás' })).toBeVisible()
    await expect(card.getByTestId('forecast-kwh')).toContainText('kWh')
    await expect(card.getByTestId('forecast-amount')).toContainText('Ft')
    await expect(card).not.toContainText('Nincs elég adat az előrejelzéshez')

    // a kártya pozitív, kiszámolt értéket mutat (nem üres vagy nulla)
    const kwh = Number((await card.getByTestId('forecast-kwh').innerText()).replace(/[^\d]/g, ''))
    const amount = Number((await card.getByTestId('forecast-amount').innerText()).replace(/[^\d]/g, ''))
    expect(kwh).toBeGreaterThan(0)
    expect(amount).toBeGreaterThan(0)
  })

  test('3 hónapnál kevesebb adat esetén csak az üzenet látszik, szám nélkül', async ({ page, erp }) => {
    const s = await erp.seed('okos-ipari', 'admin')
    await erp.login(page, s)
    const card = page.getByTestId('consumption-forecast-card')
    await expect(card).toBeVisible()
    await expect(card).toContainText('Nincs elég adat az előrejelzéshez')
    await expect(card.getByTestId('forecast-kwh')).toHaveCount(0)
    await expect(card.getByTestId('forecast-amount')).toHaveCount(0)
  })
})
