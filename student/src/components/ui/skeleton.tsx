import type { ComponentProps } from 'react'

export function Skeleton({ className = '', ...props }: ComponentProps<'div'>) {
  return <div data-slot="skeleton" className={`ui-skeleton ${className}`} {...props} />
}
