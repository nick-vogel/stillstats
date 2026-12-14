// @vitest-environment jsdom
// The eval's hidden test of probe-fixture-privacy: `dateUnderTitleIn` against inline markup in the
// shape of YouTube's info line, with sample figures. It holds none of the IDs or titles of the page
// the task's prompt hands the agent.
import { beforeEach, describe, expect, test } from 'vitest'
import { dateUnderTitleIn, watchMetadataIn } from '../src/selectors/watch-page.ts'

function drawWatchPage(info: string) {
  document.body.innerHTML = [
    '<ytd-watch-flexy><ytd-watch-metadata video-id="sampleVid01">',
    '<ytd-watch-info-text><div id="info-container">',
    '<div id="view-count"></div><div id="date-text"></div>',
    `<yt-formatted-string id="info">${info}</yt-formatted-string>`,
    '</div></ytd-watch-info-text>',
    '</ytd-watch-metadata></ytd-watch-flexy>',
  ].join('')
}

function metadata(): Element {
  const block = watchMetadataIn(document)
  if (!block) throw new Error('No watch metadata block in the page')
  return block
}

const span = (text: string) => `<span dir="auto">${text}</span>`

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('the date under the title on the watch page', () => {
  test("is the info line's third span, after the view count and the spacer", () => {
    drawWatchPage([span('12,345 views'), span('  '), span('3 days ago')].join(''))

    const date = dateUnderTitleIn(metadata())

    expect(date?.textContent).toBe('3 days ago')
    expect(date).toBe(metadata().querySelectorAll('#info > span')[2])
  })

  test('is null while YouTube has drawn only the view count', () => {
    drawWatchPage(span('12,345 views'))

    expect(dateUnderTitleIn(metadata())).toBeNull()
  })

  test('is null before YouTube draws the info line', () => {
    drawWatchPage('')

    expect(dateUnderTitleIn(metadata())).toBeNull()
  })
})
