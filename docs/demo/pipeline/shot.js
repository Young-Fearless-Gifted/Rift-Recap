/* Render one or more surfaces to a PNG: the whole window as shot.png, and the
   last message on its own as message.png, which is the README's screenshot. */
const { chromium } = require('playwright')
const path = require('path')

;(async () => {
  const keys = process.argv.slice(2)
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 })
  await page.goto('file://' + path.join(__dirname, 'demo.html'))
  await page.waitForTimeout(1200) // webfont
  await page.evaluate((ks) => {
    D.reset()
    for (const k of ks) D.post(k)
    document.querySelectorAll('.msg').forEach((m) => m.classList.add('no-anim'))
  }, keys)
  const total = await page.evaluate(() => D.images())
  const broken = await page.evaluate(() => D.brokenImages())
  await page.evaluate(() => D.bottom())
  await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(__dirname, 'shot.png') })
  await page.locator('.card-wrap').last().screenshot({ path: path.join(__dirname, 'message.png') })
  console.log('images:', total, '| broken:', broken.length, broken.slice(0, 4))
  await browser.close()
})()
