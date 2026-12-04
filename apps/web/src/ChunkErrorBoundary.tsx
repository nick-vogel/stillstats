import { Component, type ReactNode } from 'react'

interface ChunkErrorBoundaryProps {
  children: ReactNode
  /** Changing this value (such as the route address) clears a caught error so navigation recovers. */
  resetKey?: string | undefined
  reload?: (() => void) | undefined
}

interface ChunkErrorBoundaryState {
  failed: boolean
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

  static getDerivedStateFromError(): ChunkErrorBoundaryState {
    return { failed: true }
  }

  override componentDidUpdate(prevProps: ChunkErrorBoundaryProps): void {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false })
    }
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children
    const reload = this.props.reload ?? (() => window.location.reload())
    return (
      <div role="alert" className="chunk-error">
        <p>This view could not load. A newer version of Stillstats may be available.</p>
        <button className="button" type="button" onClick={reload}>
          Reload
        </button>
      </div>
    )
  }
}
