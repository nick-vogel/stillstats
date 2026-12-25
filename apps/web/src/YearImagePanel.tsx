import type { YearReportAnswer, YearReportMetric } from '@creator-analytics/api-types'
import { XIcon } from 'lucide-react'
import {
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { track } from './analytics.ts'
import { latestOnly } from './api.ts'
import { SegmentedControl } from './SegmentedControl.tsx'
import { useWideViewport } from './wide-viewport.ts'
import { YearImageOrder } from './YearImageOrder.tsx'
import {
  imageChecklistOf,
  nextImageMetricsOf,
  openingImageMetricsOf,
  type YearImage,
  type YearImageSize,
  yearImageEvent,
  yearImageFailures,
  yearImageFileOf,
  yearImageOf,
  yearImageSizes,
  yearImageText,
} from './year-image.ts'
import { drawYearImage, type YearPicture } from './year-image-draw.ts'
import { yearReportText } from './year-report.ts'

interface MakerProps {
  report: YearReportAnswer
  channel: string
  /** The metrics the page shows, which decide those the panel opens with. */
  shown: readonly YearReportMetric[]
  /** Whether RPM counts ads and YouTube Premium alone, as the page's own does. */
  adsAndPremiumOnly: boolean
}

/**
 * The panel that makes a **Year image** (stillstats#688): the app's modal dialog, and below 40rem
 * its sheet. Focus moves to the chosen size on opening, Tab stays inside, and Escape, Close and a
 * press outside close it, giving focus back to the button. Each opening starts afresh, on the chat's
 * size and the opening metrics, since nothing picked here is kept.
 */
export function YearImagePanel({
  open,
  onClose,
  button,
  ...maker
}: MakerProps & {
  open: boolean
  onClose: () => void
  button: RefObject<HTMLButtonElement | null>
}) {
  const panel = useRef<HTMLDivElement>(null)
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        ref={panel}
        className="year-image"
        aria-modal="true"
        initialFocus={() =>
          panel.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ?? true
        }
        finalFocus={() => button.current ?? true}
      >
        <div className="year-image-header">
          <DialogTitle className="options-sheet-title">{yearReportText.shareImage}</DialogTitle>
          <DialogClose className="options-sheet-close" aria-label={yearImageText.close}>
            <XIcon className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>
        <YearImageMaker {...maker} />
      </DialogContent>
    </Dialog>
  )
}

/** What the creator has picked. A new object for each pick, so a message can belong to one. */
interface Wanted {
  image: YearImage
  size: YearImageSize
}

/** A computer copies the picture, and a phone hands it to the system's share sheet. */
type Way = keyof typeof yearImageFailures

/**
 * The picture and what makes it: a preview, the size, the metrics in their order and the buttons. A
 * pick or a move draws the picture again in the browser and reads nothing. Every way out takes the
 * newest pick's picture, one still being drawn included, so none ever leaves with an older pick's. A
 * message belongs to the pick it was said of and to the newest press, so it goes when either
 * changes.
 */
function YearImageMaker({ report, channel, shown, adsAndPremiumOnly }: MakerProps) {
  const [size, setSize] = useState<YearImageSize>('chat')
  // In the order of the picture, where the checklist keeps the page's.
  const [picked, setPicked] = useState(() => openingImageMetricsOf(report, shown))
  const dark = useDarkScheme()
  // biome-ignore lint/correctness/useExhaustiveDependencies: a change of scheme draws again.
  const wanted = useMemo<Wanted>(
    () => ({
      image: yearImageOf(report, channel, picked, undefined, { adsAndPremiumOnly }),
      size,
    }),
    [report, channel, picked, adsAndPremiumOnly, size, dark],
  )
  const { drawn, newest } = usePicture(wanted)

  const way: Way = useWideViewport() ? 'copy' : 'share'
  const [can] = useState(() => ({ copy: canCopy(), share: canShare() }))
  const [said, setSaid] = useState<{ of: Wanted; text: string } | null>(null)
  const [refused, setRefused] = useState(false)
  const presses = useRef(0)

  function send() {
    const { image, size } = wanted
    presses.current += 1
    const press = presses.current
    const say = (text: string) => press === presses.current && setSaid({ of: wanted, text })
    setSaid(null)
    // The copy starts inside the press, on a picture still to come: Safari refuses one that starts
    // after a wait.
    const sent =
      way === 'copy' ? copy(newest()) : share(newest(), yearImageFileOf(image.year, size))
    sent.then(
      () => {
        track(yearImageEvent(way === 'copy' ? 'copied' : 'shared', size, image))
        if (way === 'copy') say(yearImageText.copied)
      },
      (reason: unknown) => {
        if (way === 'share' && isNoShare(reason)) return
        setRefused(true)
        say(yearImageFailures[way].refused)
      },
    )
  }

  function save() {
    const { image, size } = wanted
    newest().then(
      ({ blob }) => {
        download(blob, yearImageFileOf(image.year, size))
        track(yearImageEvent('saved', size, image))
      },
      // `usePicture` shows a drawing that failed.
      () => {},
    )
  }

  const message = said?.of === wanted ? said.text : can[way] ? '' : yearImageFailures[way].missing
  const mostId = useId()
  const boxes = imageChecklistOf(report, picked, { adsAndPremiumOnly })
  return (
    <>
      <div className="year-image-body">
        <div className="year-image-preview">
          {/* The frame has its shape before the picture is drawn, so nothing moves when it lands,
          and keeps the shown picture's until the next one does. */}
          <div className="year-image-frame" data-size={drawn?.size ?? size}>
            {drawn && (
              <img
                src={drawn.picture.url}
                alt={drawn.image.description}
                width={drawn.picture.width}
                height={drawn.picture.height}
              />
            )}
          </div>
          <p className="year-image-quiet">{yearImageText.privacy}</p>
        </div>
        <div className="year-image-choices">
          <SegmentedControl
            label={yearImageText.size}
            value={size}
            options={yearImageSizes}
            onChange={setSize}
          />
          <YearImageOrder picked={picked} onOrder={setPicked} />
          <fieldset aria-describedby={mostId}>
            <legend>{yearReportText.metrics}</legend>
            <p className="year-image-quiet" id={mostId}>
              {yearImageText.most}
            </p>
            {boxes.map(({ metric, label, checked, disabled, last }) => (
              <label key={metric}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  aria-disabled={last || undefined}
                  onChange={({ target }) =>
                    last || setPicked(nextImageMetricsOf(picked, metric, target.checked))
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
        </div>
      </div>
      <div className="year-image-footer">
        <p role="status">{message}</p>
        {/* A phone's share sheet saves too, so the phone gets the one button until that fails. */}
        {(way === 'copy' || !can.share || refused) && (
          <button type="button" className={cn('button', can[way] && 'button-quiet')} onClick={save}>
            {yearImageText.save}
          </button>
        )}
        {can[way] && (
          <button type="button" className="button" onClick={send}>
            {yearImageText[way]}
          </button>
        )}
      </div>
    </>
  )
}

/**
 * Draws each pick. `drawn` is the newest picture to land, with the pick it is of, and `newest` the
 * newest pick's, drawn or not. A drawing that fails shows the app's own message for a view that
 * could not load.
 */
function usePicture(wanted: Wanted) {
  const [drawn, setDrawn] = useState<(Wanted & { picture: YearPicture }) | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const drawing = useRef<Promise<YearPicture> | null>(null)
  useEffect(() => {
    const picture = drawYearImage(wanted.image, wanted.size)
    drawing.current = picture
    return latestOnly(
      picture,
      (picture) => setDrawn({ ...wanted, picture }),
      (message) => setFailure(message),
    )
  }, [wanted])
  if (failure !== null) throw new Error(failure)
  const newest = () => drawing.current ?? drawYearImage(wanted.image, wanted.size)
  return { drawn, newest }
}

function canCopy(): boolean {
  return 'ClipboardItem' in window && typeof navigator.clipboard?.write === 'function'
}

function canShare(): boolean {
  const file = new File([], 'stillstats.png', { type: 'image/png' })
  return navigator.canShare?.({ files: [file] }) ?? false
}

function copy(picture: Promise<YearPicture>): Promise<void> {
  const blob = picture.then((made) => made.blob)
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

async function share(picture: Promise<YearPicture>, name: string): Promise<void> {
  const { blob } = await picture
  await navigator.share({ files: [new File([blob], name, { type: blob.type })] })
}

/** Whether a share ended with nothing gone wrong: the creator closed it, or one is still open. */
function isNoShare(reason: unknown): boolean {
  return reason instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(reason.name)
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // The browser reads the file after the press, so its address goes later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const darkQuery = '(prefers-color-scheme: dark)'

/** Whether the system asks for a dark theme, which a page with no theme of its own follows. */
function useDarkScheme(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(darkQuery)
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => window.matchMedia(darkQuery).matches,
  )
}
