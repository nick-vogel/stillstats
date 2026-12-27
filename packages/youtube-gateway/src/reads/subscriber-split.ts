import { type EngagedViewsAndViews, engagedViewsAndViewsBy, oneVideoRead } from './one-video.ts'

/**
 * Engaged views and views keyed `SUBSCRIBED` and `UNSUBSCRIBED`. Google omits a status with no
 * views.
 */
export type SubscriberSplitNumbers = Record<string, EngagedViewsAndViews>

export const subscriberSplit = oneVideoRead<SubscriberSplitNumbers>({
  cacheKeyPrefix: 'subscriberSplit:v2',
  dimensions: 'subscribedStatus',
  metrics: 'engagedViews,views',
  toValue: engagedViewsAndViewsBy('subscribedStatus'),
})
