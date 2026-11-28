/**
 * どこまでクリアしたかを端末に覚えさせる。
 * 保存できない環境（プライベートモードなど）でも遊べるよう、失敗しても黙って続ける。
 */

const STORAGE_KEY = 'boxpush:progress'

export type Appearance = {
  box: 'cyan' | 'mint'
  confetti: 'paper' | 'stars'
  finale: 'rings' | 'fireworks'
}

export const REWARDS = [
  { key: 'box', value: 'mint', count: 6, label: 'ミントの箱' },
  { key: 'confetti', value: 'stars', count: 12, label: '星の紙吹雪' },
  { key: 'finale', value: 'fireworks', count: 18, label: '花火のフィナーレ' },
] as const

export type Progress = {
  /** クリア済みの面番号 */
  readonly cleared: ReadonlySet<number>
  /** 次に開く面 */
  readonly current: number
  readonly appearance: Appearance
  readonly bestMoves: Readonly<Record<number, number>>
}

export function loadProgress(levelCount: number): Progress {
  const empty: Progress = {
    cleared: new Set(), current: 1,
    appearance: { box: 'cyan', confetti: 'paper', finale: 'rings' },
    bestMoves: {},
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return empty
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return empty

    const { cleared, current, appearance, bestMoves } = data as {
      cleared?: unknown; current?: unknown; appearance?: unknown; bestMoves?: unknown
    }
    const clearedSet = new Set(
      Array.isArray(cleared)
        ? cleared.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= levelCount)
        : [],
    )
    const currentLevel =
      typeof current === 'number' && Number.isInteger(current) && current >= 1 && current <= levelCount ? current : 1
    const saved = typeof appearance === 'object' && appearance !== null ? appearance as Partial<Appearance> : {}
    const records: Record<number, number> = {}
    if (typeof bestMoves === 'object' && bestMoves !== null) {
      for (const [index, moves] of Object.entries(bestMoves)) {
        if (clearedSet.has(Number(index)) && typeof moves === 'number' && Number.isSafeInteger(moves) && moves > 0) {
          records[Number(index)] = moves
        }
      }
    }
    return {
      cleared: clearedSet, current: currentLevel,
      bestMoves: records,
      appearance: {
        box: clearedSet.size >= 6 && saved.box === 'mint' ? 'mint' : 'cyan',
        confetti: clearedSet.size >= 12 && saved.confetti === 'stars' ? 'stars' : 'paper',
        finale: clearedSet.size >= 18 && saved.finale === 'fireworks' ? 'fireworks' : 'rings',
      },
    }
  } catch {
    return empty
  }
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...progress, cleared: [...progress.cleared] }),
    )
  } catch {
    // 保存できなくてもその回は遊べる
  }
}

/** その面を開けるか。クリア済みの次の面までは開く */
export function isUnlocked(progress: Progress, index: number): boolean {
  if (index === 1) return true
  return progress.cleared.has(index - 1) || progress.cleared.has(index)
}
