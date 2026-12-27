// Moved from nick-vogel/nlvogel-site at `6d5d921`. The AC and issue numbers, the gate, the check
// scripts and any path outside `docs/research/` and this package that these comments cite are
// nlvogel-site's.

/**
 * Which files the tool takes. It refuses three kinds by name or size and leaves the rest to the
 * decode: a drag out of a Finder window can give a valid PNG an empty `type`, so an allowlist would
 * refuse it. A refusal here takes no slot. A file that fails to decode has already been given one.
 */

/** The formats the file dialog offers. */
export const ACCEPTED_MIME_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/avif',
  'image/gif',
]

/**
 * SVG decodes, but it has no fixed pixel size to preview at. HEIC is the iPhone's default format
 * and no browser outside Safari decodes it, so the creator is told what to export instead.
 */
const REFUSED = {
  svg: {
    extensions: ['svg'],
    mimeTypes: ['image/svg+xml'],
    message:
      'SVG files have no fixed pixel size, so there is nothing to preview at a real width. Export a PNG or JPEG first.',
  },
  heic: {
    extensions: ['heic', 'heif'],
    mimeTypes: ['image/heic', 'image/heif'],
    message:
      'HEIC and HEIF files do not open in most browsers. Export a JPEG or PNG from Photos and try again.',
  },
} as const

/** Refuses a video or a raw file dropped by mistake. Exactly 25 MB passes, at any pixel size. */
export const MAX_FILE_BYTES = 25 * 1024 * 1024

export type RejectReason = 'svg' | 'heic' | 'too-large'

export type AcceptVerdict =
  | { outcome: 'accept' }
  | { outcome: 'reject'; reason: RejectReason; message: string }

/** Structural, so tests need no `File` and no DOM. */
export type CandidateFile = {
  name: string
  type: string
  size: number
}

export const TOO_LARGE_MESSAGE =
  'That file is larger than 25 MB. A thumbnail export is normally a small fraction of that.'

/** Lowercased, no dot. `''` for a file with no extension, and for `.hidden`. */
const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return ''
  return name.slice(dot + 1).toLowerCase()
}

/** An OS can hand over `IMAGE/HEIC` or `image/heic; charset=binary`, and both must be refused. */
const normalizeType = (type: string): string => (type.split(';')[0] as string).trim().toLowerCase()

export const acceptImage = (file: CandidateFile): AcceptVerdict => {
  // Size first, so an oversized file is told so whatever its name or type says.
  if (file.size > MAX_FILE_BYTES) {
    return { outcome: 'reject', reason: 'too-large', message: TOO_LARGE_MESSAGE }
  }

  const type = normalizeType(file.type)
  const extension = extensionOf(file.name)

  // On the extension too, since HEIC is the format most likely to arrive with an empty type.
  for (const [reason, refusal] of Object.entries(REFUSED)) {
    const named =
      (refusal.mimeTypes as readonly string[]).includes(type) ||
      (refusal.extensions as readonly string[]).includes(extension)
    if (named) {
      return { outcome: 'reject', reason: reason as RejectReason, message: refusal.message }
    }
  }

  return { outcome: 'accept' }
}
