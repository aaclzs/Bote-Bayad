import { TriangleAlert } from 'lucide-react'
import { Component, type ReactNode } from 'react'

import { Button } from '@/components/ui/Button'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  message: string | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: null }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : null,
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div className="card mx-auto max-w-lg p-6 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-bg">
          <TriangleAlert aria-hidden="true" className="h-6 w-6 text-danger" />
        </span>
        <h2 className="mt-3 text-section-title text-strong">Something went wrong</h2>
        <p className="mt-1.5 text-caption text-muted">
          This page could not be rendered. The dashboard data has not been changed.
        </p>
        {this.state.message && (
          <p className="mt-3 rounded-panel border border-border bg-surface-soft px-3 py-2 text-left text-[12px] text-muted">
            {this.state.message}
          </p>
        )}
        <Button
          className="mt-5"
          variant="secondary"
          onClick={() => this.setState({ hasError: false, message: null })}
        >
          Try again
        </Button>
      </div>
    )
  }
}
