import type { TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea className={cn('min-h-36 w-full resize-y rounded-md border border-[#173f35]/20 bg-white p-3 text-[#18332c] outline-none placeholder:text-[#7b8984] focus:border-[#c49a4a] focus:ring-2 focus:ring-[#c49a4a]/20', className)} {...props} /> }
