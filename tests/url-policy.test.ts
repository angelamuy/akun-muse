import { describe, expect, test } from 'vitest'
import {
  isAllowedExternalUrl,
  isAllowedPopupUrl,
  isAuthOrMuseUrl,
  isHttpOrBlankUrl
} from '../src/shared/url-policy'

describe('url-policy — isAuthOrMuseUrl', () => {
  test('mengizinkan domain muse.ai dan subdomain auth OAuth', () => {
    expect(isAuthOrMuseUrl('https://muse.ai')).toBe(true)
    expect(isAuthOrMuseUrl('https://muse.ai/app')).toBe(true)
    expect(isAuthOrMuseUrl('https://sub.muse.ai/login')).toBe(true)
    expect(isAuthOrMuseUrl('https://accounts.google.com/o/oauth2/v2/auth')).toBe(true)
    expect(isAuthOrMuseUrl('https://accounts.youtube.com/accounts/SetSID')).toBe(true)
    expect(isAuthOrMuseUrl('https://appleid.apple.com/auth/authorize')).toBe(true)
    expect(isAuthOrMuseUrl('https://idmsa.apple.com/appleauth/auth')).toBe(true)
    expect(isAuthOrMuseUrl('https://iforgot.apple.com/password/verify')).toBe(true)
  })

  test('menolak domain root luas, domain asing, dan skema non-http', () => {
    expect(isAuthOrMuseUrl('https://google.com')).toBe(false)
    expect(isAuthOrMuseUrl('https://support.google.com/mail')).toBe(false)
    expect(isAuthOrMuseUrl('https://apple.com')).toBe(false)
    expect(isAuthOrMuseUrl('https://evil.com')).toBe(false)
    expect(isAuthOrMuseUrl('https://notmuse.ai')).toBe(false)
    expect(isAuthOrMuseUrl('javascript:alert(1)')).toBe(false)
    expect(isAuthOrMuseUrl('file:///C:/Windows/win.ini')).toBe(false)
    expect(isAuthOrMuseUrl('about:blank')).toBe(false)
  })
})

describe('url-policy — isAllowedPopupUrl', () => {
  test('mengizinkan string kosong, about:blank, muse.ai, dan host auth', () => {
    expect(isAllowedPopupUrl('')).toBe(true)
    expect(isAllowedPopupUrl('about:blank')).toBe(true)
    expect(isAllowedPopupUrl('https://accounts.google.com/signin')).toBe(true)
    expect(isAllowedPopupUrl('https://muse.ai/auth/callback')).toBe(true)
  })

  test('menolak domain eksternal umum dan file://', () => {
    expect(isAllowedPopupUrl('https://example.com')).toBe(false)
    expect(isAllowedPopupUrl('file:///etc/passwd')).toBe(false)
    expect(isAllowedPopupUrl('javascript:void(0)')).toBe(false)
  })
})

describe('url-policy — isAllowedExternalUrl', () => {
  test('mengizinkan http:, https:, dan mailto:', () => {
    expect(isAllowedExternalUrl('https://example.com')).toBe(true)
    expect(isAllowedExternalUrl('http://example.com/docs')).toBe(true)
    expect(isAllowedExternalUrl('mailto:help@muse.ai')).toBe(true)
  })

  test('menolak skema berbahaya, about:blank, dan URL tidak valid', () => {
    expect(isAllowedExternalUrl('file:///C:/Windows/System32/cmd.exe')).toBe(false)
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedExternalUrl('ms-msdt:/id PCWDiagnostic')).toBe(false)
    expect(isAllowedExternalUrl('about:blank')).toBe(false)
    expect(isAllowedExternalUrl('bukan url')).toBe(false)
    expect(isAllowedExternalUrl('')).toBe(false)
  })
})

describe('url-policy — isHttpOrBlankUrl', () => {
  test('mengizinkan about:blank dan URL http/https', () => {
    expect(isHttpOrBlankUrl('about:blank')).toBe(true)
    expect(isHttpOrBlankUrl('https://sso.company.com/login')).toBe(true)
    expect(isHttpOrBlankUrl('http://localhost:3000/callback')).toBe(true)
  })

  test('menolak file:// dan javascript:', () => {
    expect(isHttpOrBlankUrl('file:///C:/secret.txt')).toBe(false)
    expect(isHttpOrBlankUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpOrBlankUrl('data:text/html,<h1>x</h1>')).toBe(false)
  })
})
