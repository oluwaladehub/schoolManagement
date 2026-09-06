import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, Mail, MapPin, Phone, Quote, ShieldCheck, Users } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { localContent } from '@/content/local-content'

const { calendar, contact, fees, gallery, programmes, school } = localContent

function usePageMeta(title: string, description: string) {
  useEffect(() => {
    document.title = `${title} | ${school.name}`
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', `${title} | ${school.name}`)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description)
  }, [description, title])
}

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reducedMotion = useReducedMotion()
  return <motion.div className={className} initial={reducedMotion ? false : { opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }} transition={{ duration: .55 }}>{children}</motion.div>
}

function PageHero({ eyebrow, title, copy, image }: { eyebrow: string; title: string; copy: string; image?: string }) {
  return <section className="page-hero"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{copy}</p></div>{image && <img src={image} alt="" />}</section>
}

function PageCta() {
  return <section className="page-cta"><div><p className="eyebrow">Your child’s next chapter</p><h2>Come and experience Wesley.</h2><p>Speak with our school office about placement, requirements and the best starting point for your child.</p></div><Button variant="gold" asChild><Link to="/contact">Plan a school visit <ArrowRight /></Link></Button></section>
}

export function AboutPage() {
  usePageMeta('About us', 'Meet the community, story and educational values behind Wesley Nursery and Primary School.')
  return <><PageHero eyebrow="Our school" title="A caring community with a clear purpose." copy="Wesley exists to give children an excellent academic foundation while helping them grow in confidence, discipline and kindness." image="https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1400&q=85" />
    <section className="story-grid section-pad"><Reveal><p className="eyebrow">Our story</p><h2>Built around the promise in every child.</h2></Reveal><Reveal><p>Our school brings purposeful classroom teaching together with close pastoral care. We create steady routines, celebrate effort and give pupils the space to ask questions, make discoveries and become increasingly independent.</p><p>This first website edition uses draft school copy while the final history, leadership profiles and verified milestones are prepared.</p></Reveal></section>
    <section className="values-section section-pad"><div className="section-heading"><p className="eyebrow">What guides us</p><h2>Values made visible every day.</h2></div><div className="value-grid">{[['Knowledge','We teach for understanding, not memorisation alone.'],['Character','We practise honesty, respect, courage and responsibility.'],['Service','We learn to notice others and contribute with kindness.'],['Excellence','We set high expectations and support every pupil towards them.']].map(([title,copy],i)=><Reveal key={title}><article><span>0{i+1}</span><h3>{title}</h3><p>{copy}</p></article></Reveal>)}</div></section><PageCta /></>
}

export function AcademicsPage() {
  usePageMeta('Academics', 'Explore Wesley’s nursery and primary learning pathways and academic approach.')
  return <><PageHero eyebrow="Academics" title="Strong foundations. Curious minds." copy="Each learning stage builds knowledge, confidence and the habits children need for the next step." image="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1400&q=85" />
    <section className="programmes section-pad"><div className="section-heading"><p className="eyebrow">Learning pathways</p><h2>A clear journey from nursery to Primary 6.</h2></div>{programmes.map((programme,index)=><Reveal key={programme.name}><article className="programme-row"><span>0{index+1}</span><div><p className="programme-stage">{programme.stage}</p><h3>{programme.name}</h3><p>{programme.summary}</p></div><ul>{programme.focus.map(item=><li key={item}><Check />{item}</li>)}</ul></article></Reveal>)}</section>
    <section className="split-feature section-pad"><div className="feature-photo academics-photo" /><div><p className="eyebrow">How pupils learn</p><h2>Guidance today, independence tomorrow.</h2><p>Teachers combine clear instruction, guided practice, discussion and practical activity. Progress is observed consistently so support arrives early and achievement is recognised meaningfully.</p><Button variant="outline" asChild><Link to="/admission/calendar">View school calendar <ArrowRight /></Link></Button></div></section><PageCta /></>
}

export function AdmissionPage() {
  usePageMeta('Admissions', 'Learn how to apply to Wesley Nursery and Primary School.')
  const steps = [['01','Begin an enquiry','Contact the school office and tell us about your child and preferred class.'],['02','Visit the school','Meet our team, see the learning environment and discuss your questions.'],['03','Placement review','We confirm age, previous schooling and the most suitable class placement.'],['04','Complete enrolment','Submit the required records, confirm fees and receive the resumption guide.']]
  return <><PageHero eyebrow="Admissions" title="A simple, welcoming way to join Wesley." copy="Choosing a school is a significant family decision. We make every step clear, personal and unhurried." image="https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1400&q=85" />
    <section className="steps-section section-pad"><div className="section-heading"><p className="eyebrow">How to apply</p><h2>Four steps to a confident start.</h2></div><div className="steps-grid">{steps.map(([num,title,copy])=><Reveal key={num}><article><span>{num}</span><h3>{title}</h3><p>{copy}</p></article></Reveal>)}</div></section>
    <section className="requirements section-pad"><div><p className="eyebrow">Prepare for enrolment</p><h2>What families should bring.</h2></div><ul>{['Completed admission form','Birth certificate or age declaration','Two recent passport photographs','Previous school report, where applicable','Emergency and guardian contact details'].map(item=><li key={item}><ShieldCheck />{item}</li>)}</ul><Card><CardHeader><h3>Need fee information?</h3></CardHeader><CardContent><p>Our draft fee page explains the structure while final amounts await administrative approval.</p><Button asChild><Link to="/admission/fees">View school fees</Link></Button></CardContent></Card></section><PageCta /></>
}

export function FeesPage() {
  usePageMeta('School fees', 'Understand Wesley’s provisional nursery and primary fee structure.')
  return <><PageHero eyebrow="Admissions · Fees" title="Clear information for family planning." copy="The final fee schedule will be published after administrative approval. Contact the school office for current figures." />
    <section className="fees-section section-pad"><div className="draft-notice"><ShieldCheck /><div><strong>Provisional information</strong><p>No fee figures are being read from the new Supabase project in this phase.</p></div></div><div className="fee-grid">{fees.map(fee=><Card key={fee.className}><CardHeader><p className="eyebrow">Fee guide</p><h2>{fee.className}</h2></CardHeader><CardContent><dl><div><dt>Tuition</dt><dd>{fee.tuition}</dd></div><div><dt>Registration</dt><dd>{fee.registration}</dd></div></dl><p>{fee.note}</p></CardContent></Card>)}</div><p className="fine-print">Uniforms, books, transport, meals and optional activities may be billed separately. Confirm every amount with the school before payment.</p></section><PageCta /></>
}

export function CalendarPage() {
  usePageMeta('School calendar', 'See provisional term dates, events and admissions activities at Wesley.')
  return <><PageHero eyebrow="School calendar" title="The rhythm of school life." copy="A provisional view of academic, community and admissions dates. Final dates will be confirmed by the school office." />
    <section className="calendar-section section-pad"><div className="calendar-list">{calendar.map(entry=><Reveal key={`${entry.date}-${entry.title}`}><article><time><strong>{entry.date}</strong><span>{entry.month}</span></time><div><span className="category">{entry.category}</span><h2>{entry.title}</h2><p>{entry.detail}</p></div></article></Reveal>)}</div><aside><Clock3 /><h2>Planning ahead?</h2><p>Dates shown here are draft content for the first website release. Please confirm attendance and closure dates with the school office.</p><Button asChild><Link to="/contact">Contact the office</Link></Button></aside></section></>
}

export function GalleryPage() {
  usePageMeta('Gallery', 'Explore a provisional visual story of learning and community at Wesley.')
  return <><PageHero eyebrow="Gallery" title="Learning, friendship and discovery." copy="A first glimpse of the experiences that shape school life. Current images are curated placeholders awaiting Wesley’s own photography." />
    <section className="gallery-grid section-pad">{gallery.map((item,index)=><Reveal key={item.title} className={index === 0 || index === 5 ? 'gallery-wide' : ''}><figure><img src={item.src} alt={item.alt} loading={index > 1 ? 'lazy' : 'eager'} /><figcaption><span>{item.category}</span><strong>{item.title}</strong></figcaption></figure></Reveal>)}</section><PageCta /></>
}

export function MissionVisionPage() {
  usePageMeta('Mission and vision', 'Read Wesley’s provisional mission, vision and core commitments.')
  return <><PageHero eyebrow="Mission & vision" title="Learning with purpose. Living with character." copy="Our direction is simple: help every child build the knowledge, confidence and values to contribute well." />
    <section className="mission-grid section-pad"><Reveal><article><span>01</span><Quote /><p>To nurture confident, disciplined and curious learners through excellent teaching, attentive care and a community grounded in service.</p><h2>Our mission</h2></article></Reveal><Reveal><article className="vision"><span>02</span><Quote /><p>To be a trusted nursery and primary school where children flourish academically and grow into thoughtful, capable citizens.</p><h2>Our vision</h2></article></Reveal></section>
    <section className="promise section-pad"><Users /><div><p className="eyebrow">Our promise to families</p><h2>We will know your child, communicate clearly and keep learning purposeful.</h2></div></section><PageCta /></>
}

export function ContactPage() {
  usePageMeta('Contact', 'Contact Wesley Nursery and Primary School or arrange a school visit.')
  const [errors,setErrors]=useState<Record<string,string>>({})
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data=new FormData(event.currentTarget); const name=String(data.get('name')||'').trim(); const email=String(data.get('email')||'').trim(); const message=String(data.get('message')||'').trim(); const next:Record<string,string>={}
    if(!name) next.name='Please enter your name.'; if(!/^\S+@\S+\.\S+$/.test(email)) next.email='Enter a valid email address.'; if(message.length<10) next.message='Tell us a little more (at least 10 characters).'; setErrors(next); if(Object.keys(next).length) return
    const subject=encodeURIComponent(`Website enquiry from ${name}`); const body=encodeURIComponent(`${message}\n\nReply to: ${email}`); window.location.href=`mailto:${contact.email}?subject=${subject}&body=${body}`; toast.success('Your email app is opening. The website has not stored your message.')
  }
  return <><PageHero eyebrow="Contact" title="Let’s talk about your child’s next step." copy="Ask a question, arrange a visit or begin an admission enquiry. We would be glad to hear from you." />
    <section className="contact-layout section-pad"><div className="contact-details"><p className="eyebrow">School office</p><h2>We’re here to help.</h2><p>These contact details are placeholders in this first release and must be confirmed before launch.</p><a href={`tel:${contact.phone.replace(/\s/g,'')}`}><Phone /><span><small>Call us</small>{contact.phone}</span></a><a href={`mailto:${contact.email}`}><Mail /><span><small>Email us</small>{contact.email}</span></a><div><MapPin /><span><small>Visit us</small>{contact.address}</span></div><div><Clock3 /><span><small>Office hours</small>{contact.officeHours}</span></div></div>
      <Card><CardHeader><p className="eyebrow">Send an enquiry</p><h2>Start a conversation.</h2><p>This form opens your email app; it does not save data yet.</p></CardHeader><CardContent><form onSubmit={submit} noValidate><label>Name<Input name="name" autoComplete="name" aria-invalid={Boolean(errors.name)} />{errors.name&&<span role="alert">{errors.name}</span>}</label><label>Email<Input name="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} />{errors.email&&<span role="alert">{errors.email}</span>}</label><label>Phone <small>(optional)</small><Input name="phone" type="tel" autoComplete="tel" /></label><label>How can we help?<Textarea name="message" aria-invalid={Boolean(errors.message)} />{errors.message&&<span role="alert">{errors.message}</span>}</label><Button type="submit">Open email enquiry <Mail /></Button></form></CardContent></Card></section></>
}

export function NotFoundPage() {
  usePageMeta('Page not found', 'The requested Wesley page could not be found.')
  return <section className="not-found"><span>404</span><p className="eyebrow">Page not found</p><h1>Let’s get you back to school.</h1><p>The page you followed may have moved or does not exist.</p><Button asChild><Link to="/"><ArrowLeft /> Return home</Link></Button></section>
}
