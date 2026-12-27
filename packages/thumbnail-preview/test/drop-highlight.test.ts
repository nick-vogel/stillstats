// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

import assert from 'node:assert/strict'
import { describe, it } from 'vitest'

import { createDropHighlight } from '../src/drop-highlight.ts'

/**
 * The reported defect is a drag path, not a value, so every case here is a
 * SEQUENCE of events in the order the browser fires them. The zone ids are the
 * slot letters the two consuming components use.
 */

type Zone = 'A' | 'B' | 'C'

describe('the highlight survives an interior dragleave', () => {
  it('holds while the pointer moves from the zone onto a child of the zone', () => {
    const highlight = createDropHighlight<Zone>()

    // The pointer enters the drop zone. Both events below bubble to the same
    // zone element, which is why both are reported against 'A'.
    assert.equal(highlight.enter('A'), 'A')

    // The pointer moves onto the "Choose a file" button inside the zone. The
    // browser fires `dragenter` on the button first, then `dragleave` on the
    // surface behind it, and both bubble up.
    assert.equal(highlight.enter('A'), 'A')

    assert.equal(highlight.leave('A'), 'A', 'the interior dragleave must not put the zone out')
  })

  it('drops once the pointer leaves the zone itself', () => {
    const highlight = createDropHighlight<Zone>()

    highlight.enter('A')
    highlight.enter('A')
    highlight.leave('A')

    assert.equal(highlight.leave('A'), null)
  })

  it('moves the highlight to a neighbouring zone without the old zone putting it out', () => {
    const highlight = createDropHighlight<Zone>()

    // Crossing from A to B fires `dragenter` on B before `dragleave` on A, so
    // the A leave arrives while B is the lit zone and must be ignored.
    highlight.enter('A')
    assert.equal(highlight.enter('B'), 'B')
    assert.equal(highlight.leave('A'), 'B')
    assert.equal(highlight.leave('B'), null)
    assert.equal(highlight.enter('A'), 'A')
    assert.equal(highlight.leave('A'), null)
  })

  it('clears on drop regardless of the depth left behind', () => {
    const highlight = createDropHighlight<Zone>()

    // Three enters and no leaves at all, which is what a drop onto a nested
    // child looks like: the drop ends the drag, so the unclosed enters never
    // get their leaves.
    highlight.enter('A')
    highlight.enter('A')
    highlight.enter('A')

    assert.equal(highlight.drop(), null)
    // The next drag starts from nothing, so one enter and one leave put the zone out.
    assert.equal(highlight.enter('A'), 'A')
    assert.equal(highlight.leave('A'), null)
  })

  it('ignores an unpaired leave rather than driving the count negative', () => {
    const highlight = createDropHighlight<Zone>()

    // A drag can begin inside the zone, so the first event can be a leave. If
    // that drove the depth to -1, the next drag would count one short, and its
    // first interior dragleave would put the zone out.
    assert.equal(highlight.leave('A'), null)
    assert.equal(highlight.enter('A'), 'A')
    assert.equal(highlight.enter('A'), 'A')
    assert.equal(highlight.leave('A'), 'A')
  })
})

describe('reset recovers a drag that ended without a drop', () => {
  it('clears the depth and the highlight with no drop and no matching leaves', () => {
    const highlight = createDropHighlight<Zone>()

    // The creator drags in, moves onto a child, then drags back out of the
    // browser window or releases over something invalid. No `drop` arrives and
    // neither enter gets its leave, so without `reset` the zone stays lit for
    // the rest of the session.
    highlight.enter('A')
    highlight.enter('A')

    assert.equal(highlight.reset(), null)
    assert.equal(highlight.enter('A'), 'A')
    assert.equal(highlight.leave('A'), null)
  })

  it('leaves the counter usable for the next drag', () => {
    const highlight = createDropHighlight<Zone>()

    highlight.enter('A')
    highlight.enter('B')
    highlight.reset()

    assert.equal(highlight.enter('A'), 'A')
    assert.equal(highlight.leave('A'), null)
  })
})
