/**
 * A WebP's width and height from its RIFF header. Chrome writes the extended kind (VP8X) or the
 * plain lossy one (VP8), depending on the capture (stillstats#879).
 */
export function webpSizeOf(bytes: Buffer): { width: number; height: number } {
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('Not a WebP image')
  }
  const chunk = bytes.toString('ascii', 12, 16)
  if (chunk === 'VP8X') {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) }
  }
  if (chunk === 'VP8 ') {
    // Each number's top two bits hold a scale, not the size.
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff }
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`)
}
