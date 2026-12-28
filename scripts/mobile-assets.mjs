// Draws the mobile app's pictures from the website's icon and icon set. Run it again after changing public/icon.svg.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalendarDays, Compass, House, LibraryBig, Menu } from 'lucide-react'

const cards = readFileSync('public/icon.svg', 'utf8').match(/<rect x=.*(?=<\/svg>)/s)[0]
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage()
async function draw(svg, size, file) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  writeFileSync(`mobile/assets/${file}`, await page.screenshot({ omitBackground: true }))
}
const wrap = (inner, box = '0 0 512 512') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${inner}</svg>`

await draw(wrap(`<rect width="512" height="512" fill="#2457d6"/>${cards}`), 1024, 'icon.png')
await draw(wrap(cards, '-140 -140 792 792'), 1024, 'icon-front.png')
await draw(wrap(cards, '40 20 432 432'), 640, 'splash.png')

// One colour only: the cards behind stop short of the one in front, so the fan still reads.
const [left, right, front] = cards.replace(/fill="#[0-9a-f]+"/g, 'fill="#fff"').match(/<rect[^>]*>/g)
const gap = front.replace('fill="#fff"', 'fill="#000" stroke="#000" stroke-width="40"')
const mono = `<mask id="a" maskUnits="userSpaceOnUse" x="-200" y="-200" width="912" height="912"><rect x="-200" y="-200" width="912" height="912" fill="#fff"/>${gap}</mask><g mask="url(#a)">${left}${right}</g>${front}`
await draw(wrap(mono, '60 30 392 392'), 96, 'notification.png')
await draw(wrap(mono, '-140 -140 792 792'), 1024, 'icon-mono.png')

for (const [name, icon] of Object.entries({ home: House, library: LibraryBig, discover: Compass, calendar: CalendarDays, more: Menu }))
  for (const n of [1, 2, 3, 4]) await draw(renderToStaticMarkup(createElement(icon, { color: '#000', strokeWidth: 2 })), 24 * n, `tabs/${name}${n > 1 ? `@${n}x` : ''}.png`)
await browser.close()
