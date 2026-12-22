import { describe, it, expect } from 'vitest'
import { isAppUrl, isSafeExternalUrl, safeBranch } from '../trust'

describe('isAppUrl', () => {
  const packaged = { indexFile: '/Applications/AMP Atlas.app/out/renderer/index.html' }

  it('accepts the built page on any route', () => {
    expect(isAppUrl('file:///Applications/AMP%20Atlas.app/out/renderer/index.html#/inbox', packaged)).toBe(true)
  })

  it('refuses other files, sites and nonsense', () => {
    expect(isAppUrl('file:///Users/me/Downloads/index.html', packaged)).toBe(false)
    expect(isAppUrl('https://example.com/out/renderer/index.html', packaged)).toBe(false)
    expect(isAppUrl('', packaged)).toBe(false)
  })

  it('uses the dev server only when there is one', () => {
    const dev = { ...packaged, devUrl: 'http://localhost:5173' }
    expect(isAppUrl('http://localhost:5173/#/settings', dev)).toBe(true)
    expect(isAppUrl('http://localhost:5174/', dev)).toBe(false)
    expect(isAppUrl('http://localhost:5173/', packaged)).toBe(false)
  })
})

describe('isSafeExternalUrl', () => {
  it('opens web and mail links only', () => {
    expect(isSafeExternalUrl('https://github.com')).toBe(true)
    expect(isSafeExternalUrl('mailto:hello@example.com')).toBe(true)
    for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'smb://host/share', 'not a url']) {
      expect(isSafeExternalUrl(url)).toBe(false)
    }
  })
})

describe('safeBranch', () => {
  it('refuses names git would read as options', () => {
    expect(safeBranch('draft/new-page')).toBe('draft/new-page')
    expect(() => safeBranch('--force')).toThrow()
    expect(() => safeBranch('')).toThrow()
  })
})
