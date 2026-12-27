// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

import assert from 'node:assert/strict'
import { describe, it } from 'vitest'

import {
  ACCEPTED_MIME_TYPES,
  acceptImage,
  type CandidateFile,
  MAX_FILE_BYTES,
} from '../src/accept-image.ts'

const file = (over: Partial<CandidateFile> = {}): CandidateFile => ({
  name: 'thumbnail.png',
  type: 'image/png',
  size: 1024,
  ...over,
})

describe('the files left to the decode', () => {
  // A strict MIME allowlist would refuse the PNG from Finder, which is a valid file.
  it('takes every file it does not refuse by name or size', () => {
    for (const over of [
      { type: 'image/gif', name: 'loop.gif' },
      { type: '', name: 'from-finder.png' },
      { type: '', name: 'screenshot' },
      { type: '', name: '.heic' },
      { type: 'application/octet-stream', name: 'a.png' },
      { type: 'text/plain', name: 'notes.txt' },
    ]) {
      assert.equal(acceptImage(file(over)).outcome, 'accept', `${over.type} ${over.name}`)
    }
  })

  it('offers five formats in the file dialog', () => {
    assert.deepEqual(
      [...ACCEPTED_MIME_TYPES],
      ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif'],
    )
  })
})

describe('the named refusals', () => {
  it('refuses image/svg+xml by name', () => {
    const verdict = acceptImage(file({ type: 'image/svg+xml', name: 'logo.svg' }))
    assert.equal(verdict.outcome, 'reject')
    assert.equal(verdict.outcome === 'reject' && verdict.reason, 'svg')
  })

  it('refuses an SVG on its extension too, with an empty type', () => {
    const verdict = acceptImage(file({ type: '', name: 'logo.svg' }))
    assert.equal(verdict.outcome === 'reject' && verdict.reason, 'svg')
  })

  it('refuses image/heic and image/heif by name', () => {
    for (const type of ['image/heic', 'image/heif']) {
      const verdict = acceptImage(file({ type, name: 'IMG_0001' }))
      assert.equal(verdict.outcome === 'reject' && verdict.reason, 'heic')
    }
  })

  /**
   * HEIC IS THE CASE THAT MAKES THE EXTENSION CHECK MANDATORY. It is the
   * default iPhone format and the format most likely to arrive with an empty
   * `type`, so a type-only check would miss it exactly when it matters and
   * leave the most common single mistake this tool will see to a bare decode
   * failure with no instruction in it.
   */
  it('refuses a .heic and a .heif on the extension, with an empty type', () => {
    for (const name of ['IMG_0001.heic', 'IMG_0001.HEIF']) {
      const verdict = acceptImage(file({ type: '', name }))
      assert.equal(verdict.outcome === 'reject' && verdict.reason, 'heic', name)
    }
  })

  it('refuses a type in odd casing or with a parameter', () => {
    for (const type of ['IMAGE/HEIC', 'image/heic; charset=binary']) {
      const verdict = acceptImage(file({ type, name: 'IMG_0001' }))
      assert.equal(verdict.outcome === 'reject' && verdict.reason, 'heic', type)
    }
  })

  it('reads the LAST dot, so a dotted name is still refused', () => {
    const verdict = acceptImage(file({ type: '', name: 'thumb.v2.final.heic' }))
    assert.equal(verdict.outcome === 'reject' && verdict.reason, 'heic')
  })

  it('writes no em-dash and no exclamation mark in any message', () => {
    // The design contract bans both site-wide, and these strings reach the
    // page without passing through any copy check that scans source files.
    for (const candidate of [
      file({ type: 'image/svg+xml', name: 'a.svg' }),
      file({ type: 'image/heic', name: 'a.heic' }),
      file({ size: MAX_FILE_BYTES + 1 }),
    ]) {
      const verdict = acceptImage(candidate)
      if (verdict.outcome !== 'reject') continue
      assert.ok(!verdict.message.includes('—'), verdict.message)
      assert.ok(!verdict.message.includes('!'), verdict.message)
    }
  })
})

describe('the 25 MB ceiling', () => {
  it('accepts a file measuring exactly 25 MB, because ABOVE the ceiling is refused', () => {
    assert.equal(acceptImage(file({ size: MAX_FILE_BYTES })).outcome, 'accept')
  })

  it('refuses one byte over', () => {
    const verdict = acceptImage(file({ size: MAX_FILE_BYTES + 1 }))
    assert.equal(verdict.outcome === 'reject' && verdict.reason, 'too-large')
  })

  it('states the ceiling as 25 binary megabytes, so the message and the check agree', () => {
    assert.equal(MAX_FILE_BYTES, 26_214_400)
  })
})
