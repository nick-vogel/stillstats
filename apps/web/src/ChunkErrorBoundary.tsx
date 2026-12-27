import { Component, type ReactNode } from 'react'
import { isMissingChunk } from './chunk-error.ts'

interface ChunkErrorBoundaryProps {
  children: ReactNode
  /** Changing this value (such as the route address) clears a caught error so navigation recovers. */
  resetKey?: string | undefined
}

interface ChunkErrorBoundaryState {
  failed: boolean
  missingChunk?: boolean
}

/**
 * Catches failed lazy-chunk imports and render errors inside code-split screens, charts, and
 * popovers so an open tab after a deploy never unmounts to a blank page. React 19 forwards every
 * error caught here to `createRoot`'s `onCaughtError` callback, which reports it to GlitchTip.
 */
export class ChunkErrorBoundary extends Component<
  ChunkErrorBoundaryProps,
  ChunkErrorBoundaryState
> {
  override state: ChunkErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(error: unknown): ChunkErrorBoundaryState {
    return { failed: true, missingChunk: isMissingChunk(error) }
  }

  override componentDidUpdate(prevProps: ChunkErrorBoundaryProps): void {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false })
    }
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="chunk-error">
        <p>
          This view could not load.
          {this.state.missingChunk && ' A newer version of Stillstats may be available.'}
        </p>
        <button className="button" type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}
