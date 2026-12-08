import { chromium, firefox } from 'playwright'

export const DEFAULT_LOCAL_PREVIEW_URL = 'http://127.0.0.1:4173/'

const BROWSER_TYPES = { chromium, firefox }

export function resolvePagesBaseUrl(fallback = DEFAULT_LOCAL_PREVIEW_URL) {
  return (process.env.SCADA_PAGES_URL ?? fallback).replace(/\/?$/, '/')
}

export function resolveSmokeBrowserName(fallback = 'chromium') {
  const name = (process.env.SCADA_BROWSER ?? fallback).trim().toLowerCase()
  if (!(name in BROWSER_TYPES)) {
    throw new Error(`Unsupported SCADA_BROWSER=${name}; expected one of ${Object.keys(BROWSER_TYPES).join(', ')}`)
  }
  return name
}

export async function launchSmokeBrowser(options = {}) {
  const browserName = resolveSmokeBrowserName(options.browserName)
  const channel = options.channel ?? process.env.PLAYWRIGHT_CHANNEL
  const browser = await BROWSER_TYPES[browserName].launch({
    headless: true,
    ...(browserName === 'chromium' && channel ? { channel } : {}),
  })
  return { browser, browserName }
}

export async function openSmokePage(browser, options = {}) {
  const viewport = options.viewport ?? { width: 1440, height: 1000 }
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  return { context, page, pageErrors }
}
