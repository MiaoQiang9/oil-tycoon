import frontier from '../ui/frontier.webp'
import sky from '../ui/frontier-sky.webp'
import street from '../ui/red-rock.webp'
import wind from '../ui/wind.webp'
import auction from '../ui/auction.webp'
import workshop from '../ui/workshop.webp'
import rock from '../game/rock.webp'
import valley from '../game/valley.webp'
import structures from '../game/structures.webp'
import wagon from '../game/wagon.webp'
import scout from '../game/scout.webp'

export const fieldArt = { valley, structures, wagon, scout, rock }
export const art = {
  get 首页() {
    const animated = matchMedia('(prefers-reduced-motion: no-preference) and (aspect-ratio > 6/5)')
    return [animated.matches ? sky : frontier]
  },
  小镇: [street, wind],
  科技工坊: [workshop],
  拍卖行: [auction],
  油田: Object.values(fieldArt),
  账本: [],
}
// Keep decoded images alive across scene changes and share in-flight requests.
const decoded = new Map<string, HTMLImageElement>()
const pending = new Map<string, Promise<void>>()
export const imageFor = (url: string) => decoded.get(url)

function load(url: string, background: boolean) {
  if (decoded.has(url)) return Promise.resolve()
  const request = pending.get(url)
  if (request) return request
  const image = new Image()
  image.fetchPriority = background ? 'low' : 'high'
  image.src = url
  const task = image
    .decode()
    .then(() => {
      decoded.set(url, image)
    })
    .finally(() => pending.delete(url))
  pending.set(url, task)
  return task
}

export function prepare(scene: keyof typeof art, background = false) {
  return Promise.all(art[scene].map((url) => load(url, background)))
}

export function anticipate(scene: keyof typeof art) {
  // A failed speculative request will be retried when entering the scene.
  void prepare(scene, true).catch(() => {})
}
