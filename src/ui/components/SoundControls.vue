<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref } from 'vue'
import { soundKey } from '../../runtime/sound'

const levels = inject(soundKey, null)
const root = ref<HTMLElement>()
const toggle = ref<HTMLButtonElement>()
const open = ref(false)
const silent = computed(() => levels?.muted || (!levels?.music && !levels?.wind && !levels?.effects))
const channels = { music: '背景音乐', wind: '环境音效', effects: '操作音效' }
function outside(e: Event) {
  if (!root.value?.contains(e.target as Node)) close()
}
function close() {
  open.value = false
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('focusin', outside)
}
function show() {
  if (open.value) return close()
  open.value = true
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('focusin', outside)
}
function escape() {
  close()
  toggle.value?.focus()
}
onBeforeUnmount(close)
</script>

<template>
  <section v-if="levels" ref="root" class="sound" @keydown.esc.stop="escape">
    <button
      ref="toggle"
      class="speaker"
      aria-label="声音设置"
      title="声音设置"
      :aria-expanded="open"
      @click="show"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 9h4l5-5v16l-5-5H3Z" fill="currentColor" stroke="none" />
        <path v-if="silent" d="M16 9l6 6m0-6-6 6" />
        <path v-else d="M15 8q4 4 0 8M18 5q7 7 0 14" />
      </svg>
    </button>
    <section v-if="open" class="mixer" aria-label="音量">
      <label v-for="(name, channel) in channels" :key="channel">
        {{ name }} <span>{{ levels[channel] }}%</span>
        <input
          v-model.number="levels[channel]"
          type="range"
          min="0"
          max="100"
          :aria-label="name"
          @input="levels.muted = false"
        />
      </label>
      <button :aria-pressed="levels.muted" @click="levels.muted = !levels.muted">
        {{ levels.muted ? '取消静音' : '全部静音' }}
      </button>
    </section>
  </section>
</template>

<style scoped>
.sound {
  position: relative;
}
.sound .speaker {
  display: grid;
  width: 2.8em;
  height: 2.35em;
  padding: 0;
  place-items: center;
  color: #ffd385;
}
.speaker svg {
  width: 1.45em;
  height: 1.45em;
}
.sound .mixer {
  position: absolute;
  z-index: 5;
  right: 0;
  top: calc(100% + 0.55em);
  width: 17em;
  background: #38231f;
  color: #ffebc5;
  border: 2px solid #c49153;
  border-radius: 0.6em;
  padding: 1em;
  box-shadow: 0 0.5em 1.5em #24131277;
  letter-spacing: normal;
  text-align: left;
}
.mixer span {
  float: right;
  color: #ffce73;
}
.sound .mixer input {
  display: block;
  margin: 0.6em 0 1em;
  padding: 0;
  width: 100%;
  accent-color: #ffbd59;
  cursor: pointer;
}
.sound .mixer button {
  width: 100%;
  font-size: 1em;
}
</style>
