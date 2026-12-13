import arrowRight from '../assets/kubai/arrow-right.svg?raw'
import bookOpen from '../assets/kubai/book-open.svg?raw'
import check from '../assets/kubai/check.svg?raw'
import chevronRight from '../assets/kubai/chevron-right.svg?raw'
import circleCheck from '../assets/kubai/circle-check.svg?raw'
import circleX from '../assets/kubai/circle-x.svg?raw'
import contrast from '../assets/kubai/contrast.svg?raw'
import copy from '../assets/kubai/copy.svg?raw'
import fileText from '../assets/kubai/file-text.svg?raw'
import flask from '../assets/kubai/flask.svg?raw'
import globe from '../assets/kubai/globe.svg?raw'
import info from '../assets/kubai/info.svg?raw'
import layers from '../assets/kubai/layers.svg?raw'
import lightbulb from '../assets/kubai/lightbulb.svg?raw'
import lockOpen from '../assets/kubai/lock-open.svg?raw'
import menu from '../assets/kubai/menu.svg?raw'
import monitor from '../assets/kubai/monitor.svg?raw'
import moon from '../assets/kubai/moon.svg?raw'
import pause from '../assets/kubai/pause.svg?raw'
import play from '../assets/kubai/play.svg?raw'
import rotateCcw from '../assets/kubai/rotate-ccw.svg?raw'
import star from '../assets/kubai/star.svg?raw'
import sun from '../assets/kubai/sun.svg?raw'
import trophy from '../assets/kubai/trophy.svg?raw'
import wifiOff from '../assets/kubai/wifi-off.svg?raw'
import x from '../assets/kubai/x.svg?raw'

export const KUBAI_ICONS = {
  'arrow-right': arrowRight,
  'book-open': bookOpen,
  check,
  'chevron-right': chevronRight,
  'circle-check': circleCheck,
  'circle-x': circleX,
  contrast,
  copy,
  'file-text': fileText,
  flask,
  globe,
  info,
  layers,
  lightbulb,
  'lock-open': lockOpen,
  menu,
  monitor,
  moon,
  pause,
  play,
  'rotate-ccw': rotateCcw,
  star,
  sun,
  trophy,
  'wifi-off': wifiOff,
  x,
} as const

export type KubaiIconName = keyof typeof KUBAI_ICONS

let maskSeq = 0

export function kubaiSvg(name: KubaiIconName, size = 16, cls?: string): string {
  let svg = KUBAI_ICONS[name].trim()
  if (svg.includes('mask id="')) {
    const prefix = `ki${++maskSeq}-`
    svg = svg.replace(/id="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
  }
  const attrs = `width="${size}" height="${size}" aria-hidden="true" focusable="false"${cls ? ` class="${cls}"` : ''}`
  return svg.replace(/width="24" height="24"/, attrs)
}
