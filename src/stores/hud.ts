import { defineStore } from 'pinia'
import type { Speed } from '../runtime/GameClock'
import { FieldController } from '../runtime/FieldController'

export const useHud = defineStore('hud', {
  state: () => ({
    elapsed: 0,
    paused: false,
    speed: 1 as Speed,
    ...new FieldController(() => {}).snapshot(),
  }),
})
