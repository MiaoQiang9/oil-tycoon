export type Speed = 1 | 2
export const STEP = 50

export class GameClock {
  private remainder = 0
  private elapsed = 0
  private paused = false
  private speed: Speed = 1

  get snapshot() {
    return { elapsed: this.elapsed, paused: this.paused, speed: this.speed } as const
  }

  get fraction() {
    return this.remainder
  }
  restore(step: number, speed: Speed, remainder: number) {
    this.elapsed = step * STEP
    this.speed = speed
    this.remainder = remainder
    this.paused = true
  }
  setSpeed(speed: Speed) {
    this.speed = speed
  }

  toggle() {
    this.paused = !this.paused
  }

  hide() {
    this.remainder = 0
    this.paused = true
  }

  advance(delta: number) {
    if (this.paused || !Number.isFinite(delta) || delta <= 0) return 0
    this.remainder += delta * this.speed
    const steps = Math.floor(this.remainder / STEP)
    this.remainder -= steps * STEP
    this.elapsed += steps * STEP
    return steps
  }
}

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
