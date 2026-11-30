import type { BlockRemovalPreviewAnswer } from '@creator-analytics/api-types'
import { useId, useState } from 'react'
import { QuietButton } from './QuietButton.tsx'
import {
  cancelRemovalText,
  confirmRemovalText,
  defaultLeavingOf,
  losesProTextOf,
  removalLineOf,
} from './subscribe.ts'

/**
 * The chooser "Remove a block" opens in the Pro section (stillstats#23): the day the user's slots
 * drop and to how many, and while the slots left cannot hold every Pro channel, each Pro channel
 * by its name with a checkbox, the newest picks checked first, and "Loses Pro on <date>" beside
 * each checked one. The confirm sends the checked channels, and is enabled only with exactly as
 * many checked as must leave and no block change under way, so a second click sends no second
 * removal; the cancel closes it and changes nothing.
 */
export function BlockRemoval({
  preview,
  totalBlocks,
  titleOf,
  blockChanging,
  onConfirm,
  onCancel,
}: {
  preview: BlockRemovalPreviewAnswer
  /** The user's blocks before the removal, paid and granted. */
  totalBlocks: number
  /** A channel's name, as Settings lists it. */
  titleOf: (channelId: string) => string
  /** A block's add, removal or keep is under way. */
  blockChanging: boolean
  onConfirm: (leaving: string[]) => void
  onCancel: () => void
}) {
  const [chosen, setChosen] = useState(() => new Set(defaultLeavingOf(preview)))
  const id = useId()
  const leaving = preview.channels.filter((channelId) => chosen.has(channelId))

  function toggle(channelId: string, checked: boolean) {
    setChosen((before) => {
      const next = new Set(before)
      if (checked) next.add(channelId)
      else next.delete(channelId)
      return next
    })
  }

  return (
    <div className="block-removal">
      <p>{removalLineOf(preview, totalBlocks)}</p>
      {preview.leave > 0 && (
        <ul className="block-removal-channels">
          {preview.channels.map((channelId, place) => (
            <li className="block-removal-channel" key={channelId}>
              <input
                id={`${id}-${place}`}
                type="checkbox"
                checked={chosen.has(channelId)}
                onChange={(event) => toggle(channelId, event.target.checked)}
              />
              <label htmlFor={`${id}-${place}`}>{titleOf(channelId)}</label>
              {chosen.has(channelId) && (
                <span className="channel-pro-note">{losesProTextOf(preview.periodEnd)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="app-actions">
        <button
          className="button"
          type="button"
          disabled={blockChanging || leaving.length !== preview.leave}
          onClick={() => onConfirm(leaving)}
        >
          {confirmRemovalText}
        </button>
        <QuietButton onClick={onCancel}>{cancelRemovalText}</QuietButton>
      </div>
    </div>
  )
}
