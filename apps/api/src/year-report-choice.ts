import type { YearReportMetric } from '@creator-analytics/api-types'
import { type Scoped, yearReportMetricChoices } from '@creator-analytics/database'
import { eq } from 'drizzle-orm'

/** The channel's stored Year report metrics, in the fixed order, or undefined when none is stored. */
export async function readYearReportChoice(
  tx: Scoped<'user'>,
  channelId: string,
): Promise<YearReportMetric[] | undefined> {
  const [row] = await tx.sql
    .select({ metrics: yearReportMetricChoices.metrics })
    .from(yearReportMetricChoices)
    .where(eq(yearReportMetricChoices.channelId, channelId))
  return row?.metrics
}

/** Stores the channel's Year report metrics, replacing any choice it held. */
export async function saveYearReportChoice(
  tx: Scoped<'user'>,
  channelId: string,
  metrics: readonly YearReportMetric[],
): Promise<void> {
  const values = { metrics: [...metrics], updatedAt: tx.now }
  await tx.sql
    .insert(yearReportMetricChoices)
    .values({ channelId, ...values })
    .onConflictDoUpdate({ target: yearReportMetricChoices.channelId, set: values })
}
