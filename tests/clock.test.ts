import { expect, it } from 'vitest'
import { GameClock, formatTime } from '../src/runtime/GameClock'

it('每 50 毫秒一步，保留不足一步的余量', () => {
  const clock = new GameClock()
  expect(clock.snapshot).toEqual({elapsed: 0, paused: false, speed: 1})
  expect(clock.advance(49)).toBe(0)
  expect(clock.advance(1)).toBe(1)
  expect(clock.snapshot.elapsed).toBe(50)
})

it.each([25, 100])('帧间隔 %i ms 时每秒 20 步', delta => {
  const clock = new GameClock()
  let steps = 0
  for (let i=0;i<1000;i+=delta) steps += clock.advance(delta)
  expect(steps).toBe(20)
  expect(clock.snapshot.elapsed).toBe(1000)
})

it('暂停保留余量与倍率', () => {
  const clock = new GameClock()
  clock.setSpeed(2)
  clock.advance(20)
  clock.toggle()
  expect(clock.advance(1000)).toBe(0)
  clock.toggle()
  expect(clock.advance(5)).toBe(1)
  expect(clock.advance(500)).toBe(20)
})

it('倍率只影响未来增量', () => {
  const clock = new GameClock()
  clock.advance(1000)
  clock.setSpeed(2)
  clock.advance(1000)
  expect(formatTime(clock.snapshot.elapsed)).toBe('00:03')
  clock.setSpeed(1)
  expect(clock.advance(1000)).toBe(20)
  expect(clock.snapshot.elapsed).toBe(4000)
})

it('后台清空余量，重复隐藏不恢复', () => {
  const clock = new GameClock()
  clock.advance(40)
  clock.hide()
  clock.hide()
  expect(clock.advance(30000)).toBe(0)
  expect(clock.snapshot.paused).toBe(true)
  clock.toggle()
  expect(clock.advance(10)).toBe(0)
})

it('整秒向下取整并跨分钟显示', () => {
  expect(formatTime(59999)).toBe('00:59')
  expect(formatTime(60000)).toBe('01:00')
})
