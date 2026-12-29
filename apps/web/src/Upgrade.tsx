import {
  type BillingPlan,
  newestAverageSize,
  type UpgradeAnswer,
} from '@creator-analytics/api-types'
import { useEffect, useRef, useState } from 'react'
import { track } from './analytics.ts'
import { latestOnly, readAnswer, useRequestState } from './api.ts'
import { refusalMessageOf } from './refusals.ts'
import type { Route } from './route.ts'
import { subscribeTexts } from './subscribe.ts'
import {
  type Pricing,
  planTexts,
  pricingOf,
  readyLineOf,
  startLinesOf,
  type UpgradeFeature,
  upgradeFeatures,
  upgradeText,
  upgradeViewedEvent,
} from './upgrade.ts'

type UpgradeView =
  | { kind: 'comparisons'; answer: UpgradeAnswer }
  | { kind: 'refused'; message: string }

async function readUpgrade(channelId: string, format: Route['format']): Promise<UpgradeView> {
  const query = format === 'all' ? '' : `?format=${format}`
  const body = await readAnswer<UpgradeAnswer>(`/api/channels/${channelId}/upgrade${query}`)
  if ('refusal' in body || 'error' in body) {
    return { kind: 'refused', message: refusalMessageOf(body, 'the upgrade') }
  }
  return { kind: 'comparisons', answer: body }
}

/**
 * The Upload comparisons card's count: how many of the channel's uploads are ready for review
 * today, the larger comparison's, from 2, and today's start date line for each comparison under 2,
 * for the list's format. Until the answer lands, or when it is refused, it holds its place alone.
 * The place is as tall as the ready line, so no card moves as it lands. A channel with a comparison
 * under 2 shows longer lines, and the cards below move down by what they take over the place, since
 * only the answer tells (stillstats#758).
 */
function ComparisonCounts({ answer }: { answer: UpgradeAnswer | null }) {
  const comparisons = answer?.comparisons ?? []
  const ready = readyLineOf(comparisons)
  const lines = startLinesOf(comparisons)
  return (
    <div className="upgrade-counts">
      <ul className="upgrade-comparisons-place" aria-hidden="true">
        <li className="upgrade-ready">{upgradeText.readyLine(newestAverageSize)}</li>
      </ul>
      {(ready !== null || lines.length > 0) && (
        <ul className="upgrade-comparisons">
          {ready !== null && <li className="upgrade-ready">{ready}</li>}
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FeatureCard({
  feature,
  answer,
}: {
  feature: UpgradeFeature
  answer: UpgradeAnswer | null
}) {
  const className =
    feature.key === 'next' ? 'upgrade-feature upgrade-feature-next' : 'upgrade-feature'
  return (
    <li className={className}>
      <h2>{feature.title}</h2>
      {feature.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {feature.key === 'comparisons' && <ComparisonCounts answer={answer} />}
    </li>
  )
}

/**
 * The two pricing cards, Monthly and the recommended Yearly, with the amounts of the configured
 * Stripe prices. With no prices each card keeps its name, its button and any line that names no
 * amount, and shows no amount and no badge.
 */
function PricingCards({
  pricing,
  onSubscribe,
  openingCheckout,
}: {
  pricing: Pricing
  onSubscribe: (plan: BillingPlan) => void
  openingCheckout: boolean
}) {
  const { monthly, annual } = planTexts
  return (
    <>
      <ul className="upgrade-plans">
        <li className="upgrade-plan">
          <h2>{monthly.name}</h2>
          {pricing.monthly !== null && (
            <p className="upgrade-price">
              <span className="upgrade-amount">{pricing.monthly}</span>{' '}
              <span className="upgrade-period">{monthly.period}</span>
            </p>
          )}
          <p className="upgrade-plan-detail">{monthly.detail}</p>
          <button
            className="button button-outline"
            type="button"
            disabled={openingCheckout}
            onClick={() => onSubscribe('monthly')}
          >
            {subscribeTexts.monthly}
          </button>
        </li>
        <li className="upgrade-plan upgrade-plan-recommended">
          <h2>{annual.name}</h2>
          {pricing.saving !== null && (
            <p className="upgrade-badge">{annual.badge(pricing.saving)}</p>
          )}
          {pricing.annual !== null && (
            <p className="upgrade-price">
              <span className="upgrade-amount">{pricing.annual}</span>{' '}
              <span className="upgrade-period">{annual.period}</span>
            </p>
          )}
          {pricing.annualPerMonth !== null && (
            <p className="upgrade-plan-detail">{annual.detail(pricing.annualPerMonth)}</p>
          )}
          <button
            className="button"
            type="button"
            disabled={openingCheckout}
            onClick={() => onSubscribe('annual')}
          >
            {subscribeTexts.annual}
          </button>
        </li>
      </ul>
      <p className="upgrade-prices-note">{upgradeText.pricesNote}</p>
    </>
  )
}

/**
 * The pricing cards' places and their note's while the first answer loads (stillstats#758): each
 * card's own text, hidden, so it is as tall as the card at every width. The amounts are not known
 * yet, so a digit holds their line.
 */
function PricingCardsPlace() {
  const { monthly, annual } = planTexts
  const places = [
    { name: monthly.name, detail: monthly.detail, button: subscribeTexts.monthly },
    { name: annual.name, detail: annual.detail('0'), button: subscribeTexts.annual },
  ]
  return (
    <div className="upgrade-pricing-place" aria-busy="true">
      <div className="upgrade-plans" aria-hidden="true">
        {places.map(({ name, detail, button }) => (
          <div className="upgrade-plan-place" key={name}>
            <h2>{name}</h2>
            <p className="upgrade-price">
              <span className="upgrade-amount">0</span>
            </p>
            <p className="upgrade-plan-detail">{detail}</p>
            <span className="button">{button}</span>
          </div>
        ))}
      </div>
      <p className="placeholder upgrade-prices-note-place" aria-hidden="true">
        <span>{upgradeText.pricesNote}</span>
      </p>
    </div>
  )
}

/**
 * The upgrade screen: the eyebrow, the heading and the line under it, then the feature cards,
 * the Upload comparisons one with the channel's own count for the list's format. Its owner
 * (`canUpgrade`) gets the two pricing cards, whose buttons open Checkout as Settings' do, once the
 * channel's first answer lands, and their places until then; another member, or a paid channel,
 * gets none. It sends `upgrade_screen_viewed` once each time it opens for a channel.
 */
export function Upgrade({
  channelId,
  route,
  canUpgrade,
  onSubscribe,
  openingCheckout,
}: {
  /** Null while the channels or the preferences are read. */
  channelId: string | null
  route: Route
  /** Whether a purchase is offered for the channel, as `upgradeOfferedFor` says. */
  canUpgrade: boolean
  onSubscribe: (plan: BillingPlan) => void
  /** Checkout is opening: the subscribe buttons are disabled until the browser leaves for it. */
  openingCheckout: boolean
}) {
  const { format } = route
  const [view, setView] = useRequestState<UpgradeView>(`${channelId}?${format}`)
  // The prices of the channel's latest answer, which a format change keeps while the next answer
  // loads: none until the first answer for the channel lands, so no pricing card shows before it.
  // A refusal keeps the cards with no amount, so the owner can still subscribe.
  const [prices, setPrices] = useState<{
    channelId: string
    prices: UpgradeAnswer['prices']
  } | null>(null)

  // Once for each channel the screen opens on: a re-render or a late entitlements answer sends
  // nothing more. The ref outlives StrictMode's second effect.
  const viewedFor = useRef<string | null>(null)
  useEffect(() => {
    if (channelId === null || viewedFor.current === channelId) return
    viewedFor.current = channelId
    track(upgradeViewedEvent)
  }, [channelId])

  useEffect(() => {
    if (channelId === null) return
    const show = (next: UpgradeView) => {
      setView(next)
      setPrices({ channelId, prices: next.kind === 'comparisons' ? next.answer.prices : null })
    }
    return latestOnly(readUpgrade(channelId, format), show, (message) =>
      show({ kind: 'refused', message }),
    )
  }, [channelId, format, setView])

  const answer = view?.kind === 'comparisons' ? view.answer : null
  return (
    <div className="upgrade">
      <div className="upgrade-intro">
        <p className="upgrade-eyebrow">{upgradeText.eyebrow}</p>
        <h1>{upgradeText.heading}</h1>
        <p>{upgradeText.pitch}</p>
      </div>
      {view?.kind === 'refused' && <p role="alert">{view.message}</p>}
      <ul className="upgrade-features">
        {upgradeFeatures.map((feature) => (
          <FeatureCard key={feature.key} feature={feature} answer={answer} />
        ))}
      </ul>
      {canUpgrade &&
        (prices !== null && prices.channelId === channelId ? (
          <PricingCards
            pricing={pricingOf(prices.prices)}
            onSubscribe={onSubscribe}
            openingCheckout={openingCheckout}
          />
        ) : (
          <PricingCardsPlace />
        ))}
    </div>
  )
}
