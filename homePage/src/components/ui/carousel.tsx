import useEmblaCarousel, { type UseEmblaCarouselType } from 'embla-carousel-react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { createContext, useContext, useEffect, useState, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type Api = UseEmblaCarouselType[1]
const CarouselContext = createContext<{ api: Api; canPrev: boolean; canNext: boolean } | null>(null)
export function Carousel({ className, children, ...props }: ComponentProps<'div'>) { const [ref,api]=useEmblaCarousel({ loop:false }); const [canPrev,setPrev]=useState(false); const [canNext,setNext]=useState(false); useEffect(()=>{ if(!api)return; const sync=()=>{setPrev(api.canScrollPrev());setNext(api.canScrollNext())}; sync();api.on('select',sync);return()=>{api.off('select',sync)} },[api]); return <CarouselContext.Provider value={{api,canPrev,canNext}}><div className={cn('relative',className)} role="region" aria-roledescription="carousel" {...props}><div ref={ref} className="overflow-hidden">{children}</div></div></CarouselContext.Provider> }
export function CarouselContent({ className, ...props }: ComponentProps<'div'>) { return <div className={cn('flex -ml-4',className)} {...props} /> }
export function CarouselItem({ className, ...props }: ComponentProps<'div'>) { return <div className={cn('min-w-0 shrink-0 basis-full pl-4',className)} role="group" aria-roledescription="slide" {...props} /> }
function useCarousel(){ const value=useContext(CarouselContext); if(!value) throw new Error('Carousel controls must be inside Carousel'); return value }
export function CarouselPrevious(){ const {api,canPrev}=useCarousel(); return <button type="button" className="carousel-control prev" disabled={!canPrev} onClick={()=>api?.scrollPrev()} aria-label="Previous slide"><ArrowLeft /></button> }
export function CarouselNext(){ const {api,canNext}=useCarousel(); return <button type="button" className="carousel-control next" disabled={!canNext} onClick={()=>api?.scrollNext()} aria-label="Next slide"><ArrowRight /></button> }
