<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { money } from '../../sim/model'

const props = defineProps<{ cash: number; revenue: number }>()
const displayed = ref(props.cash)
const gain = ref(0)
let frame = 0

// Both delivery points credit revenue. Refunds and other cash changes bypass the effect.
watch(
  () => [props.cash, props.revenue] as const,
  ([cash, revenue], [, previous]) => {
    cancelAnimationFrame(frame)
    const received = revenue - previous
    if (received <= 0) {
      displayed.value = cash
      gain.value = 0
      return
    }
    gain.value = received
    const from = displayed.value
    if (cash <= from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayed.value = cash
      return
    }
    const start = performance.now()
    function count() {
      const t = Math.min(1, (performance.now() - start) / 620)
      displayed.value = cash - Math.round((cash - from) * (1 - t) ** 3)
      if (t < 1) frame = requestAnimationFrame(count)
    }
    frame = requestAnimationFrame(count)
  },
)
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <div class="balance" :key="revenue" :class="{ paid: gain }" :aria-label="'余额 ' + money(cash)">
    <span aria-hidden="true">$</span>
    <b aria-hidden="true">{{ money(displayed) }}</b>
    <small v-if="gain" aria-hidden="true" @animationend="gain = 0">+{{ money(gain) }}</small>
  </div>
</template>

<style scoped>
.balance {
  position: relative;
  white-space: nowrap;
  pointer-events: none;
}
.paid b {
  transform-origin: left center;
  animation: bounce 950ms ease-out;
}
.paid span {
  animation: flip 600ms ease-out;
}
small {
  position: absolute;
  left: 2.5cqw;
  top: 95%;
  color: #97ffc4;
  font: bold 1.12cqw/1 monospace;
  text-shadow:
    0 0.1cqw #132f23,
    0 0 0.45cqw #3ac68b88;
  animation: credit 1s ease-out forwards;
}
@keyframes bounce {
  0%,
  100% {
    transform: none;
  }
  16% {
    transform: translateY(-1.05cqw) scale(1.12);
    color: #fff9ce;
    text-shadow: 0 0 0.7cqw #ffbd39;
  }
  34% {
    transform: translateY(-0.48cqw) scale(0.98);
  }
  48%,
  80% {
    transform: translateY(-0.7cqw);
    color: #ffeb91;
  }
}
@keyframes flip {
  35% {
    transform: translateY(-0.85cqw) rotateY(180deg) scale(1.22);
    filter: brightness(1.4);
  }
  75% {
    transform: translateY(0.12cqw) rotateY(360deg);
  }
  100% {
    transform: rotateY(360deg);
  }
}
@keyframes credit {
  0% {
    opacity: 0;
    transform: translateY(0.5cqw);
  }
  18%,
  72% {
    opacity: 1;
    transform: translateY(-0.35cqw);
  }
  100% {
    opacity: 0;
    transform: translateY(-0.95cqw);
  }
}
@media (prefers-reduced-motion: reduce) {
  .paid b,
  .paid span {
    animation: none;
  }
  small {
    animation-name: fade;
  }
}
@keyframes fade {
  75% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
</style>
