// Limits: these tests cover the two YouTube addresses, the links' names and their events as pure
// values. They open no page: Google documents neither address, so whether each reaches the right
// Studio screen rests on the maintainer's check by hand (stillstats#100). app.test.ts renders the
// links and clicks them.
import { describe, expect, test } from 'vitest'
import { editLinkOf, studioLinkOpenedEvent, uploadLinkOf } from './studio-links.ts'

describe('"Get more views" (stillstats#100)', () => {
  test("opens YouTube's upload screen, named for what it does and that it opens a new tab", () => {
    const { text, href, label } = uploadLinkOf('sidebar')

    expect({ text, href, label }).toStrictEqual({
      text: 'Get more views',
      href: 'https://www.youtube.com/upload',
      label: 'Get more views. Upload a video in YouTube Studio. Opens in a new tab.',
    })
  })

  test.each(['sidebar', 'revenue_card'] as const)(
    'from the %s, sends the upload target and that place, and no id',
    (place) => {
      expect(uploadLinkOf(place).event).toStrictEqual({
        name: 'studio_link_opened',
        target: 'upload',
        place,
      })
    },
  )
})

describe('"Edit in YouTube Studio" (stillstats#100)', () => {
  test("opens the video's edit page in Studio, named for what it does and that it opens a new tab", () => {
    const { text, href, label } = editLinkOf('dQw4w9WgXcQ')

    expect({ text, href, label }).toStrictEqual({
      text: 'Edit in YouTube Studio',
      href: 'https://studio.youtube.com/video/dQw4w9WgXcQ/edit',
      label: 'Edit in YouTube Studio. Opens in a new tab.',
    })
  })

  test('escapes an id that a path segment cannot hold as it is', () => {
    expect(editLinkOf('a/b?c').href).toBe('https://studio.youtube.com/video/a%2Fb%3Fc/edit')
  })

  test("sends the edit target from the detail screen, and not the video's id", () => {
    expect(editLinkOf('dQw4w9WgXcQ').event).toStrictEqual({
      name: 'studio_link_opened',
      target: 'edit',
      place: 'detail',
    })
  })
})

describe('the event either link sends', () => {
  test('carries only its target and place', () => {
    expect(studioLinkOpenedEvent('upload', 'revenue_card')).toStrictEqual({
      name: 'studio_link_opened',
      target: 'upload',
      place: 'revenue_card',
    })
  })
})
