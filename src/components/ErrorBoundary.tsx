import { Component, type ReactNode } from 'react'

/** Shows the error instead of a blank page if a view crashes. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="main">
        <div className="notice error stack" style={{ gap: 10 }}>
          <span>Page error: {this.state.error.message}</span>
          <div className="row">
            <button className="btn-sm" onClick={() => this.setState({ error: null })}>Retry</button>
            <a className="btn btn-sm" href="#/history" onClick={() => this.setState({ error: null })}>Back to history</a>
          </div>
        </div>
      </div>
    )
  }
}
