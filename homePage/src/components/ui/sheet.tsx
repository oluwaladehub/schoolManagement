import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const Sheet = DialogPrimitive.Root
export const SheetTrigger = DialogPrimitive.Trigger
export const SheetClose = DialogPrimitive.Close
export function SheetContent({ className, children, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return <DialogPrimitive.Portal><DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-[#0b2921]/55 backdrop-blur-sm" /><DialogPrimitive.Content className={cn('fixed inset-y-0 right-0 z-[71] w-[min(88vw,380px)] bg-[#fffdf8] p-6 shadow-2xl', className)} {...props}>{children}<DialogPrimitive.Close className="absolute right-5 top-5 rounded-md p-2" aria-label="Close menu"><X /></DialogPrimitive.Close></DialogPrimitive.Content></DialogPrimitive.Portal>
}
export function SheetHeader({ className, ...props }: ComponentProps<'div'>) { return <div className={cn('mb-6 pr-10', className)} {...props} /> }
export const SheetTitle = DialogPrimitive.Title
export const SheetDescription = DialogPrimitive.Description
