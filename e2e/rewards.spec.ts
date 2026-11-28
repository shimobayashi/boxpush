import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function walk(page: Page, directions: string[]): Promise<void> {
  for (const direction of directions) {
    await page.keyboard.press(`Arrow${direction[0]!.toUpperCase()}${direction.slice(1)}`)
    await page.waitForTimeout(140)
  }
}

async function openLevel(page: Page, index: number): Promise<void> {
  await page.goto('./')
  await page.evaluate((current) => {
    localStorage.setItem('boxpush:progress', JSON.stringify({
      cleared: Array.from({ length: current - 1 }, (_, i) => i + 1), current,
    }))
  }, index)
  await page.reload()
}

const chapterRoutes = [
  { index: 6, route: 'ULLDULLDRDRLUURD' },
  { index: 12, route: 'LLDDDRULUURDDDRR' },
  { index: 18, route: 'RRRRRDDDUUULLDRURDDULLULLLDRRLDDD' },
]

for (const { index, route } of chapterRoutes) {
  test(`${index}面では章の達成と演出の解放を祝い、選んだ見た目を保存する`, async ({ page }) => {
    await openLevel(page, index)
    await expect(page.locator('#chapter-label')).toHaveText(`第 ${index / 6} 章 · 5 / 6`)
    const reward = index === 6 ? { id: 'box-color', value: 'mint' }
      : index === 12 ? { id: 'confetti-style', value: 'stars' }
        : { id: 'finale-style', value: 'fireworks' }
    await page.locator('#menu-button').click()
    await expect(page.locator(`#${reward.id} option[value="${reward.value}"]`)).toBeDisabled()
    await page.getByRole('button', { name: 'とじる', exact: true }).click()
    await page.waitForTimeout(140)
    const directions: Record<string, string> = { U: 'up', D: 'down', L: 'left', R: 'right' }
    await walk(page, [...route].map((key) => directions[key]!))
    await expect(page.locator('#celebration-title')).toHaveText(`第 ${index / 6} 章クリア`)
    await expect(page.locator('#celebration-detail')).toContainText('解放')
    await expect(page.locator('#chapter-progress')).toHaveAttribute('value', '6')
    if (index === 18) {
      await expect(page.locator('#level-select')).toBeVisible({ timeout: 3000 })
    } else {
      await expect(page.locator('#level-label')).toHaveText(`面 ${String(index + 1).padStart(2, '0')}`, { timeout: 3000 })
      await expect(page.locator('#chapter-label')).toHaveText(`第 ${index / 6 + 1} 章 · 0 / 6`)
      await page.locator('#menu-button').click()
    }
    await expect(page.locator(`#${reward.id} option[value="${reward.value}"]`)).toBeEnabled()
    await page.locator(`#${reward.id}`).selectOption(reward.value)
    await page.reload()
    await page.locator('#menu-button').click()
    await expect(page.locator(`#${reward.id}`)).toHaveValue(reward.value)
  })
}

test('自己最少手数を保存し、更新したときだけ改善を知らせる', async ({ page }) => {
  await page.goto('./')
  const solution = ['right', 'down', 'right', 'up']
  await walk(page, ['down', 'up', ...solution])
  await expect(page.locator('#level-label')).toHaveText('面 02')

  const replay = async () => {
    await page.locator('#menu-button').click()
    await page.locator('#level-grid button').filter({ hasText: /^1$/ }).click()
    await page.waitForTimeout(140)
  }
  await replay()
  await expect(page.locator('#record-label')).toHaveText('自己最少 6 手')
  await walk(page, solution)
  await expect(page.locator('#celebration-title')).toHaveText('自己記録更新')
  await expect(page.locator('#celebration-detail')).toHaveText('前より 2 手少なく解けた')
  await expect(page.locator('#level-label')).toHaveText('面 02')
  await page.reload()

  for (const route of [solution, ['down', 'up', ...solution]]) {
    await replay()
    await expect(page.locator('#record-label')).toHaveText('自己最少 4 手')
    await walk(page, route)
    await expect(page.locator('#level-text')).toContainText('手でクリア')
    await expect(page.locator('#celebration')).toBeHidden()
    await expect(page.locator('#level-label')).toHaveText('面 02')
  }
})

test('保存された不正な面番号や記録で演出を解放せず、遊び始められる', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => {
    localStorage.setItem('boxpush:progress', JSON.stringify({
      cleared: [1, 1, 2, 3, 4, 5, 1.5, 20], current: 1.5,
      appearance: { box: 'mint', confetti: 'stars', finale: 'fireworks' },
      bestMoves: { 1: -3, 2: 4.5, 3: 8 },
    }))
  })
  await page.reload()
  await expect(page.locator('#chapter-label')).toHaveText('第 1 章 · 5 / 6')
  await expect(page.locator('#record-label')).toHaveText('')
  await walk(page, ['down'])
  await expect(page.locator('#move-label')).toHaveText('1 手')
  await page.locator('#menu-button').click()
  await expect(page.locator('#box-color')).toHaveValue('cyan')
  await expect(page.locator('#box-color option[value="mint"]')).toBeDisabled()
})

test('面選択の見た目を方向キーで切り替えても盤面は動かない', async ({ page }) => {
  await openLevel(page, 7)
  await page.locator('#menu-button').click()
  await page.locator('#box-color').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('#box-color')).toHaveValue('mint')
  await expect(page.locator('#move-label')).toHaveText('0 手')
  await page.getByRole('button', { name: 'とじる', exact: true }).click()
  await page.waitForTimeout(140)
  await walk(page, ['left'])
  await expect(page.locator('#move-label')).toHaveText('1 手')
})

test('短い画面でも指で面選択をスクロールして演出を選べる', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('./')
  await page.locator('#menu-button').click()
  const touch = await page.context().newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 305, y: 480 }] })
  for (let y = 460; y >= 160; y -= 30) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 305, y }] })
    await page.waitForTimeout(20)
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => page.locator('#level-select').evaluate((element) => element.scrollTop)).toBeGreaterThan(20)
})

test('操作後は音楽が続き、消音と面選択で止まり、戻ると再開する', async ({ page }) => {
  await page.addInitScript(() => {
    // スピーカーへ送る実際の波形を読む。音の作り方や音符の数には依存しない。
    const NativeContext = window.AudioContext
    window.AudioContext = class extends NativeContext {
      constructor(options?: AudioContextOptions) {
        super(options)
        const speaker = this.destination
        const input = this.createGain()
        const analyser = this.createAnalyser()
        input.connect(analyser).connect(speaker)
        Object.defineProperty(this, 'destination', { value: input })
        Object.assign(window, {
          audioRms: () => {
            const samples = new Float32Array(analyser.fftSize)
            analyser.getFloatTimeDomainData(samples)
            return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
          },
        })
      }
    }
  })
  await page.goto('./')
  await walk(page, ['down'])
  await page.waitForTimeout(1200)
  const rms = () => page.evaluate(() => (window as unknown as { audioRms: () => number }).audioRms())
  await expect.poll(rms).toBeGreaterThan(0.0001)

  await page.getByRole('button', { name: '音を止める', exact: true }).click()
  await expect.poll(rms).toBeLessThan(0.00001)
  await page.getByRole('button', { name: '音を出す', exact: true }).click()
  await expect.poll(rms).toBeGreaterThan(0.0001)

  await page.getByRole('button', { name: '面を選ぶ', exact: true }).click()
  await expect.poll(rms).toBeLessThan(0.00001)
  await page.getByRole('button', { name: 'とじる', exact: true }).click()
  await expect.poll(rms).toBeGreaterThan(0.0001)
})
