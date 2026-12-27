// Limits: these tests cover the two YouTube addresses, the links' names and their events as pure
// values. They open no page: Google documents neither address, so whether each reaches the right
// Studio screen rests on the maintainer's check by hand (stillstats#100). app-*.test.ts renders the
// links and clicks them.
import { describe, expect, test } from 'vitest'
import { editLinkOf } from './studio-edit-link.ts'
import { studioLinkOpenedEvent, uploadLinkOf } from './studio-links.ts'

describe('"Get more views" (stillstats#100)', () => {
  test("opens YouTube's upload screen, named for what it does and that it opens a new tab", () => {
    const { text, href, label } = uploadLinkOf('sidebar', 'everything')

    expect({ text, href, label }).toStrictEqual({
      text: 'Get more views',
      href: 'https://www.youtube.com/upload',
      label: 'Get more views. Upload a video in YouTube Studio. Opens in a new tab.',
    })
  })

  test.for([
    ['sidebar', 'everything'],
    ['sidebar', 'revenue'],
    ['summary_card', 'everything'],
    ['summary_card', 'revenue'],
  ] as const)(
    'from the %s in the view %s, sends the upload target, that place and that view, and no id',
    ([place, view]) => {
      expect(uploadLinkOf(place, view).event).toStrictEqual({
        name: 'studio_link_opened',
        target: 'upload',
        place,
        view,
      })
    },
  )
})

describe('"Edit in YouTube Studio" (stillstats#100)', () => {
  test("opens the video's edit page in Studio, named for what it does and that it opens a new tab", () => {
    const { text, href, label } = editLinkOf('Kp4xW9rT2mE', 'everything')

    expect({ text, href, label }).toStrictEqual({
      text: 'Edit in YouTube Studio',
      href: 'https://studio.youtube.com/video/Kp4xW9rT2mE/edit',
      label: 'Edit in YouTube Studio. Opens in a new tab.',
    })
  })

  test('escapes an id that a path segment cannot hold as it is', () => {
    expect(editLinkOf('a/b?c', 'everything').href).toBe(
      'https://studio.youtube.com/video/a%2Fb%3Fc/edit',
    )
  })

  test.for(['everything', 'revenue'] as const)(
    "sends the edit target from the detail screen in the view %s, and not the video's id",
    (view) => {
      expect(editLinkOf('Kp4xW9rT2mE', view).event).toStrictEqual({
        name: 'studio_link_opened',
        target: 'edit',
        place: 'detail',
        view,
      })
    },
  )
})

describe('the event either link sends', () => {
  test('carries only its target, its place and the view', () => {
    expect(studioLinkOpenedEvent('upload', 'summary_card', 'revenue')).toStrictEqual({
      name: 'studio_link_opened',
      target: 'upload',
      place: 'summary_card',
      view: 'revenue',
    })
  })
})
