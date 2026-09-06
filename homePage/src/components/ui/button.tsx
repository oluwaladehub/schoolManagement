import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva('inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c49a4a] disabled:pointer-events-none disabled:opacity-50', {
  variants: { variant: { default: 'bg-[#173f35] text-white hover:bg-[#245649]', gold: 'bg-[#edcc82] text-[#173f35] hover:bg-[#f4d998]', outline: 'border border-[#173f35]/25 bg-transparent text-[#173f35] hover:bg-[#173f35]/5', ghost: 'text-[#173f35] hover:bg-[#173f35]/5' } },
  defaultVariants: { variant: 'default' },
})
type Props = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean }
export function Button({ asChild, className, variant, ...props }: Props) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant }), className)} {...props} />
}
