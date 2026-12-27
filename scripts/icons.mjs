// Renders public/icon.svg into the PNGs the web app and Android need. Run after changing the icon.
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const svg = readFileSync('public/icon.svg', 'utf8')
const square = svg.replace(' rx="112"', '') // full bleed, for shapes the launcher cuts itself
const inner = svg.replace(/<rect width="512"[^>]*\/>/, '')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
async function render(path, size, markup, scale = 1, radius = '0') {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px;overflow:hidden;border-radius:${radius}}svg{display:block;width:100%;height:100%;transform:scale(${scale})}</style>${markup}`)
  await page.screenshot({ path, omitBackground: true })
}
await render('public/icon-192.png', 192, svg)
await render('public/icon-512.png', 512, svg)
await render('public/icon-maskable.png', 512, square)
const res = 'android/app/src/main/res'
if (existsSync(res)) {
  for (const [d, n] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    await render(`${res}/mipmap-${d}/ic_launcher.png`, 48 * n, svg)
    await render(`${res}/mipmap-${d}/ic_launcher_round.png`, 48 * n, square, 1, '50%')
    await render(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * n, inner, 0.72)
  }
}
await browser.close()
