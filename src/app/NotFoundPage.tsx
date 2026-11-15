import { Link } from 'react-router-dom'

import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/Button'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="card w-full max-w-md rounded-[24px] p-10 text-center">
        <Logo size={36} className="mx-auto" />
        <h1 className="mt-4 text-section-title text-strong">Page not found</h1>
        <p className="mt-2 text-caption text-muted">
          That address does not exist. Check the link, or return to the overview.
        </p>
        <Link to="/" className="mt-6 inline-block">
          <Button variant="secondary" size="sm">
            Back to overview
          </Button>
        </Link>
      </div>
    </div>
  )
}
