// MAGI
import { describe, expect, it } from 'vitest'
import { escapeHtml } from '@/ssr/render.js'

describe('SSR output escaping', () => {
  it('renders record strings as text, never HTML', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)> & "quoted"')).toBe('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quoted&quot;')
  })
})
// /MAGI
