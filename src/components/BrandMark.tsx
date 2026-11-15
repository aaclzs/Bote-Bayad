import { Logo } from '@/components/Logo'

export function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  if (collapsed) {
    return (
      <span className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute h-11 w-11 rounded-full bg-blue-400/25 blur-xl"
        />
        <Logo size={44} className="relative" />
      </span>
    )
  }

  return (
    <div className="flex items-center gap-3">
      <span className="relative flex shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute h-12 w-12 rounded-full bg-blue-400/25 blur-xl"
        />
        <Logo size={44} className="relative" />
      </span>
      <span className="title-gradient brand-sheen text-[26px] font-bold leading-none tracking-tight">
        Bote-Bayad
      </span>
    </div>
  )
}
