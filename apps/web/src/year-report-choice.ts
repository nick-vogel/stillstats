import type {
  ErrorAnswer,
  RefusalAnswer,
  YearReportMetric,
  YearReportMetricsAnswer,
} from '@creator-analytics/api-types'
import { useEffect, useState } from 'react'
import { latestOnly, readAnswer } from './api.ts'
import { failedSaveNotice, settledOf, writeQueue } from './preferences.ts'
import { type RefusalTexts, refusalMessageOf } from './refusals.ts'

/** What the page knows of one channel's choice of metrics. */
interface ChannelChoice {
  /** The choice the server holds: null for none, when the page shows its defaults. */
  stored: YearReportMetric[] | null
  /** The creator's newest choice while its save is out, on screen ahead of `stored`. */
  picked: YearReportMetric[] | null
  /** Why the newest choice was not saved, until the next one. */
  failure: string | null
}

/** The choice of metrics as the page reads it, for the channel on view. */
export interface YearReportChoice {
  /** Whether the stored choice was read. */
  known: boolean
  /** The metrics on screen, or null with no choice made, and before it is known. */
  metrics: YearReportMetric[] | null
  /** Why the choice could not be read, else null. */
  refusal: string | null
  /** Why the newest choice was not saved, and the one before it is back, else null. */
  failure: string | null
  /** Shows a choice at once and saves it for the channel. */
  choose: (metrics: YearReportMetric[]) => void
}

/**
 * Each channel's saves, one after the other, so the server keeps the last tick of two fast ones.
 * They are the module's, not the page's, so the page opened again while a save is out reads the
 * choice after it.
 */
const saves = new Map<string, ReturnType<typeof writeQueue>>()

function savesOf(channelId: string): ReturnType<typeof writeQueue> {
  const queue = saves.get(channelId) ?? writeQueue()
  saves.set(channelId, queue)
  return queue
}

const pathOf = (channelId: string) => `/api/channels/${channelId}/year-report-metrics`

/** A save that failed on Stillstats' side, or for a metric it does not know, only asks for another try. */
const failedSaveTexts: RefusalTexts = {
  invalid_metric: failedSaveNotice,
  internal: failedSaveNotice,
}

/** Stores the channel's choice: null once stored, else the refusal's text. */
async function saveChoice(channelId: string, metrics: YearReportMetric[]): Promise<string | null> {
  try {
    const response = await fetch(pathOf(channelId), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ metrics }),
    })
    if (response.ok) return null
    const refused = (await response.json()) as RefusalAnswer | ErrorAnswer
    return refusalMessageOf(refused, 'the year report', failedSaveTexts)
  } catch {
    return failedSaveNotice
  }
}

/**
 * The channel's choice of Year report metrics (stillstats#679), read once for each channel the page
 * shows and saved at each change. A choice shows before its save lands. When the newest save fails,
 * the last choice the server took is back, with why; one that fails while a newer choice waits
 * changes nothing on screen, as the newer one carries its own whole list. Each save belongs to the
 * channel it was made for, whichever is on view when it lands. A refused read is tried again when
 * `read`, the page's own channel and year, changes.
 */
export function useYearReportChoice(channelId: string | null, read: string): YearReportChoice {
  const [choices, setChoices] = useState<Record<string, ChannelChoice>>({})
  const [refused, setRefused] = useState<{ read: string; message: string } | null>(null)
  const choice = channelId === null ? undefined : choices[channelId]
  const known = choice !== undefined

  useEffect(() => {
    if (channelId === null || known) return
    return latestOnly(
      settledOf(savesOf(channelId))().then(() =>
        readAnswer<YearReportMetricsAnswer>(pathOf(channelId)),
      ),
      (body) => {
        if ('refusal' in body || 'error' in body) {
          setRefused({ read, message: refusalMessageOf(body, 'the year report') })
          return
        }
        const stored = body.metrics
        setChoices((all) => ({ ...all, [channelId]: { stored, picked: null, failure: null } }))
      },
      (message) => setRefused({ read, message }),
    )
  }, [channelId, read, known])

  function change(of: string, next: (current: ChannelChoice) => ChannelChoice) {
    setChoices((all) => {
      const current = all[of]
      return current ? { ...all, [of]: next(current) } : all
    })
  }

  function choose(metrics: YearReportMetric[]) {
    if (channelId === null) return
    change(channelId, ({ stored }) => ({ stored, picked: metrics, failure: null }))
    void savesOf(channelId)(() => saveChoice(channelId, metrics)).then((failure) =>
      change(channelId, (current) => {
        const stored = failure === null ? metrics : current.stored
        // A newer choice is on screen, and its own save says how it went.
        if (current.picked !== metrics) return { ...current, stored }
        return { stored, picked: null, failure }
      }),
    )
  }

  return {
    known,
    metrics: choice?.picked ?? choice?.stored ?? null,
    refusal: !known && refused?.read === read ? refused.message : null,
    failure: choice?.failure ?? null,
    choose,
  }
}
