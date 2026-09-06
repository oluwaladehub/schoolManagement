import { ArrowRight, BookOpen, HeartHandshake, Quote, Sparkles } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Spotlight } from '@/components/aceternity/spotlight'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel'

const pillars = [
  { icon: BookOpen, label: 'Purposeful learning', text: 'Strong foundations in literacy, numeracy, creativity and independent thinking.' },
  { icon: HeartHandshake, label: 'Caring community', text: 'A calm school culture where every child is known, supported and encouraged.' },
  { icon: Sparkles, label: 'Growing character', text: 'Daily habits that build confidence, discipline, kindness and service.' },
]

const heroSlides = [
  { image: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=2000&q=88', alt: 'Primary school pupil concentrating during a lesson' },
  { image: 'https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=2000&q=88', alt: 'Young pupils learning together in a bright classroom' },
  { image: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=2000&q=88', alt: 'Teacher supporting children during an early years activity' },
]

export default function HomePage() {
  const reducedMotion = useReducedMotion()
  const [activeSlide, setActiveSlide] = useState(0)

  useEffect(() => {
    if (reducedMotion) return
    const timer = window.setInterval(() => setActiveSlide((current) => (current + 1) % heroSlides.length), 6000)
    return () => window.clearInterval(timer)
  }, [reducedMotion])
  return (
    <>
      <section className="hero-section">
        <Spotlight />
        <div className="hero-media" aria-live="off">
          {heroSlides.map((slide, index) => <div key={slide.image} className={index === activeSlide ? 'hero-slide active' : 'hero-slide'} style={{ backgroundImage: `url(${slide.image})` }} role="img" aria-label={slide.alt} aria-hidden={index !== activeSlide} />)}
        </div>
        <div className="hero-wash" />
        <motion.div className="hero-content" initial={reducedMotion ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7 }}>
          <p className="eyebrow">Welcome to Wesley Nur & Pri</p>
          <h1>A bright beginning.<br /><em>A confident future.</em></h1>
          <p className="hero-copy">A warm nursery and primary school where thoughtful teaching, strong values and personal attention help every learner flourish.</p>
          <div className="hero-actions"><Link className="button primary" to="/admission">Explore admissions <ArrowRight /></Link><Link className="button secondary" to="/about">Discover our school</Link></div>
        </motion.div>
        <div className="hero-dots" aria-label="Choose hero image">{heroSlides.map((slide,index)=><button key={slide.image} type="button" className={index === activeSlide ? 'active' : ''} onClick={()=>setActiveSlide(index)} aria-label={`Show image ${index+1}`} aria-current={index === activeSlide ? 'true' : undefined} />)}</div>
      </section>
      <section className="intro-section section-pad">
        <div><p className="eyebrow">A place to belong</p><h2>Education that sees the whole child.</h2></div>
        <p>At Wesley, learning is more than completing a lesson. We help children ask better questions, practise good judgement, work with others and develop the confidence to try again.</p>
      </section>
      <section className="pillar-grid section-pad" aria-label="Our educational pillars">
        {pillars.map(({ icon: Icon, label, text }, index) => <motion.article key={label} initial={reducedMotion ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .4 }} transition={{ delay: index * .08 }}><Icon /><span>0{index + 1}</span><h3>{label}</h3><p>{text}</p></motion.article>)}
      </section>
      <section className="home-story section-pad">
        <div className="home-story-photo" role="img" aria-label="Teacher guiding primary pupils in class" />
        <div><p className="eyebrow">The Wesley experience</p><h2>Small moments that shape capable learners.</h2><p>From a child reading a new sentence aloud to a class solving a problem together, progress grows through attentive teaching and everyday encouragement.</p><Link className="text-link" to="/academics">Explore our learning pathways <ArrowRight /></Link></div>
      </section>
      <section className="home-quote section-pad">
        <div className="section-heading"><p className="eyebrow">A shared commitment</p><h2>School works best when families and teachers move together.</h2></div>
        <Carousel aria-label="Community commitments"><CarouselContent>
          {[['A school that listens','Clear, respectful communication helps us understand each child and respond early.'],['A school that notices effort','We celebrate progress, thoughtful choices and the courage to keep learning.'],['A school with steady standards','Warmth and discipline work together to create a safe, purposeful environment.']].map(([title,copy])=><CarouselItem key={title} className="basis-full md:basis-1/2"><article><Quote /><h3>{title}</h3><p>{copy}</p></article></CarouselItem>)}
        </CarouselContent><CarouselPrevious /><CarouselNext /></Carousel>
      </section>
      <section className="home-links section-pad"><div><p className="eyebrow">Plan your visit</p><h2>See where your child could flourish.</h2></div><div><Link to="/admission">Admissions <ArrowRight /></Link><Link to="/admission/fees">School fees <ArrowRight /></Link><Link to="/admission/calendar">Calendar <ArrowRight /></Link><Link to="/contact">Contact us <ArrowRight /></Link></div></section>
    </>
  )
}
