import type { InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) { return <input className={cn('min-h-12 w-full rounded-md border border-[#173f35]/20 bg-white px-3 text-[#18332c] outline-none placeholder:text-[#7b8984] focus:border-[#c49a4a] focus:ring-2 focus:ring-[#c49a4a]/20', className)} {...props} /> }
