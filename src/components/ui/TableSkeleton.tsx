import { Skeleton } from './Skeleton'

export function TableSkeleton({ rows = 9 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-5">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-8 w-full" />
      ))}
    </div>
  )
}
