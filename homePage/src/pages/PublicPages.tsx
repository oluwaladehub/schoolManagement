import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, Images, Mail, MapPin, Phone, Quote, ShieldCheck, Users, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import {
  GreenArcDoodle,
  HeroZigzagDivider,
  PinkRingDoodle,
  SparkleStarDoodle,
  StarburstSealDoodle,
  SunburstRaysDoodle,
  ZigzagSquiggleDoodle,
} from '@/components/home/HomeDoodles'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { localContent } from '@/content/local-content'
import { fetchPublicGallery, mockGalleryData, type PublicGalleryData, type PublicGalleryPhoto } from '@/lib/gallery-api'

const { calendar, contact, fees, programmes, school } = localContent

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
  return (
    <motion.div
      className={className}
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45 }}
    >
      {children}
    </motion.div>
  )
}

function PageHero({
  eyebrow,
  title,
  copy,
  image,
  imageAlt = '',
}: {
  eyebrow: string
  title: string
  copy: string
  image?: string
  imageAlt?: string
}) {
  return (
    <section className="hp-subhero">
      <SparkleStarDoodle className="hp-doodle-star" />
      <SunburstRaysDoodle className="hp-doodle-rays" />
      <div className={image ? 'hp-subhero-inner' : 'hp-subhero-inner single'}>
        <div>
          <p className="hp-subhero-eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="hp-subhero-copy">{copy}</p>
        </div>
        {image && (
          <div className="hp-subhero-media">
            <PinkRingDoodle className="hp-wonder-pink-ring" />
            <GreenArcDoodle className="hp-wonder-green-arc" />
            <img src={image} alt={imageAlt} />
          </div>
        )}
      </div>
      <HeroZigzagDivider />
    </section>
  )
}

function PageCta() {
  return (
    <section className="hp-section-wrap" aria-label="Plan a school visit">
      <div className="hp-scallop-purple hp-cta-banner">
        <StarburstSealDoodle className="hp-cta-seal" />
        <ZigzagSquiggleDoodle className="hp-cta-squiggle" />
        <div className="hp-cta-inner">
          <h2>Come and experience Wesley.</h2>
          <p>Speak with our school office about placement, requirements and the best starting point for your child.</p>
          <div className="hp-cta-actions">
            <Link className="hp-btn-green" to="/contact">
              Plan a school visit <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export function AboutPage() {
  usePageMeta('About us', 'Meet the community, story and educational values behind Wesley Nursery and Primary School.')
  const values = [
    ['Knowledge', 'We teach for understanding, not memorisation alone.'],
    ['Character', 'We practise honesty, respect, courage and responsibility.'],
    ['Service', 'We learn to notice others and contribute with kindness.'],
    ['Excellence', 'We set high expectations and support every pupil towards them.'],
  ]

  return (
    <>
      <PageHero
        eyebrow="Our school"
        title="A caring community with a clear purpose."
        copy="Wesley exists to give children an excellent academic foundation while helping them grow in confidence, discipline and kindness."
        image="https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1400&q=85"
        imageAlt="Wesley school pupils smiling outdoors together"
      />

      <section className="hp-section-wrap">
        <Reveal>
          <div className="hp-scallop-card hp-story-grid">
            <div>
              <p className="hp-section-eyebrow">Our story</p>
              <h2 className="hp-heading">Built around the promise in every child.</h2>
            </div>
            <div className="hp-story-body">
              <p>
                Our school brings purposeful classroom teaching together with close pastoral care. We create steady routines, celebrate effort and give pupils the space to ask questions, make discoveries and become increasingly independent.
              </p>
              <p>
                This first website edition uses draft school copy while the final history, leadership profiles and verified milestones are prepared.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="hp-section-wrap">
        <div className="hp-sub-header">
          <p className="hp-section-eyebrow">What guides us</p>
          <h2 className="hp-heading">Values made visible every day.</h2>
        </div>
        <div className="hp-values-grid">
          {values.map(([title, copy], i) => (
            <Reveal key={title}>
              <article className="hp-value-card">
                <span className={`hp-badge-num tone-${i}`}>0{i + 1}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <PageCta />
    </>
  )
}

export function AcademicsPage() {
  usePageMeta('Academics', 'Explore Wesley’s nursery and primary learning pathways and academic approach.')

  return (
    <>
      <PageHero
        eyebrow="Academics"
        title="Strong foundations. Curious minds."
        copy="Each learning stage builds knowledge, confidence and the habits children need for the next step."
        image="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1400&q=85"
        imageAlt="Teacher guiding primary pupils during a classroom lesson"
      />

      <section className="hp-section-wrap">
        <div className="hp-sub-header">
          <p className="hp-section-eyebrow">Learning pathways</p>
          <h2 className="hp-heading">A clear journey from nursery to Primary 6.</h2>
        </div>
        <div className="hp-programmes-list">
          {programmes.map((programme, index) => (
            <Reveal key={programme.name}>
              <article className="hp-programme-card">
                <span className={`hp-badge-num tone-${index}`}>0{index + 1}</span>
                <div>
                  <span className="hp-stage-pill">{programme.stage}</span>
                  <h3>{programme.name}</h3>
                  <p>{programme.summary}</p>
                </div>
                <ul className="hp-check-list">
                  {programme.focus.map((item) => (
                    <li key={item}>
                      <span className="hp-check-dot" aria-hidden="true">
                        <Check size={14} />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="hp-section-wrap">
        <Reveal>
          <div className="hp-scallop-card hp-wonder-grid">
            <div className="hp-wonder-media">
              <PinkRingDoodle className="hp-wonder-pink-ring" />
              <GreenArcDoodle className="hp-wonder-green-arc" />
              <img
                className="hp-wonder-photo"
                src="https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=1400&q=85"
                alt="Young learners collaborating at a classroom table"
              />
            </div>
            <div>
              <p className="hp-section-eyebrow">How pupils learn</p>
              <h2 className="hp-heading">Guidance today, independence tomorrow.</h2>
              <p className="hp-copy">
                Teachers combine clear instruction, guided practice, discussion and practical activity. Progress is observed consistently so support arrives early and achievement is recognised meaningfully.
              </p>
              <div className="hp-wonder-cta-row">
                <Link className="hp-btn-green" to="/admission/calendar">
                  View school calendar <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      <PageCta />
    </>
  )
}

export function AdmissionPage() {
  usePageMeta('Admissions', 'Learn how to apply to Wesley Nursery and Primary School.')
  const steps = [
    ['01', 'Begin an enquiry', 'Contact the school office and tell us about your child and preferred class.'],
    ['02', 'Visit the school', 'Meet our team, see the learning environment and discuss your questions.'],
    ['03', 'Placement review', 'We confirm age, previous schooling and the most suitable class placement.'],
    ['04', 'Complete enrolment', 'Submit the required records, confirm fees and receive the resumption guide.'],
  ]

  return (
    <>
      <PageHero
        eyebrow="Admissions"
        title="A simple, welcoming way to join Wesley."
        copy="Choosing a school is a significant family decision. We make every step clear, personal and unhurried."
        image="https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1400&q=85"
        imageAlt="Teacher helping young pupils during an early years activity"
      />

      <section className="hp-section-wrap">
        <div className="hp-sub-header">
          <p className="hp-section-eyebrow">How to apply</p>
          <h2 className="hp-heading">Four steps to a confident start.</h2>
        </div>
        <div className="hp-steps-grid">
          {steps.map(([num, title, copy], i) => (
            <Reveal key={num}>
              <article className="hp-value-card">
                <span className={`hp-badge-num tone-${i}`}>{num}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="hp-section-wrap">
        <Reveal>
          <div className="hp-scallop-card hp-requirements-grid">
            <div>
              <p className="hp-section-eyebrow">Prepare for enrolment</p>
              <h2 className="hp-heading">What families should bring.</h2>
            </div>
            <ul className="hp-check-list">
              {[
                'Completed admission form',
                'Birth certificate or age declaration',
                'Two recent passport photographs',
                'Previous school report, where applicable',
                'Emergency and guardian contact details',
              ].map((item) => (
                <li key={item}>
                  <span className="hp-check-dot" aria-hidden="true">
                    <ShieldCheck size={14} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="hp-info-card">
              <h3>Need fee information?</h3>
              <p>Our draft fee page explains the structure while final amounts await administrative approval.</p>
              <Link className="hp-btn-green" to="/admission/fees">
                View school fees <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <PageCta />
    </>
  )
}

export function FeesPage() {
  usePageMeta('School fees', 'Understand Wesley’s provisional nursery and primary fee structure.')

  return (
    <>
      <PageHero
        eyebrow="Admissions · Fees"
        title="Clear information for family planning."
        copy="The final fee schedule will be published after administrative approval. Contact the school office for current figures."
      />

      <section className="hp-section-wrap">
        <div className="hp-draft-notice">
          <ShieldCheck size={24} aria-hidden="true" />
          <div>
            <strong>Current term fee guide</strong>
            <p>Tuition and registration figures are confirmed directly by the school office each term. Reach out to our admissions team for the latest schedule for your child’s class.</p>
          </div>
        </div>

        <div className="hp-fee-grid">
          {fees.map((fee) => (
            <div key={fee.className} className="hp-stamp-outer">
              <article className="hp-stamp-inner hp-fee-card">
                <div>
                  <span className="hp-section-eyebrow">Fee guide</span>
                  <h2>{fee.className}</h2>
                  <dl>
                    <div>
                      <dt>Tuition</dt>
                      <dd>{fee.tuition}</dd>
                    </div>
                    <div>
                      <dt>Registration</dt>
                      <dd>{fee.registration}</dd>
                    </div>
                  </dl>
                </div>
                <p className="hp-fee-note">{fee.note}</p>
              </article>
            </div>
          ))}
        </div>

        <p className="hp-fine-print">
          Uniforms, books, transport, meals and optional activities may be billed separately. Confirm every amount with the school before payment.
        </p>
      </section>

      <PageCta />
    </>
  )
}

export function CalendarPage() {
  usePageMeta('School calendar', 'See provisional term dates, events and admissions activities at Wesley.')

  return (
    <>
      <PageHero
        eyebrow="School calendar"
        title="The rhythm of school life."
        copy="A provisional view of academic, community and admissions dates. Final dates will be confirmed by the school office."
      />

      <section className="hp-section-wrap hp-calendar-layout">
        <div className="hp-calendar-list">
          {calendar.map((entry) => (
            <Reveal key={`${entry.date}-${entry.title}`}>
              <article className="hp-calendar-item">
                <time>
                  <strong>{entry.date}</strong>
                  <span>{entry.month}</span>
                </time>
                <div>
                  <span className="hp-stage-pill">{entry.category}</span>
                  <h2>{entry.title}</h2>
                  <p>{entry.detail}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        <aside className="hp-scallop-purple hp-calendar-aside">
          <Clock3 size={30} color="#FFE55C" aria-hidden="true" />
          <h2>Planning ahead?</h2>
          <p>
            Dates shown here are draft content for the first website release. Please confirm attendance and closure dates with the school office.
          </p>
          <Link className="hp-btn-green" to="/contact">
            Contact the office <ArrowRight size={16} />
          </Link>
        </aside>
      </section>
    </>
  )
}

export function GalleryPage() {
  usePageMeta('Gallery', 'Explore albums and moments of learning, excursions and community at Wesley.')
  const [data, setData] = useState<PublicGalleryData>(mockGalleryData)
  const [syncing, setSyncing] = useState(true)
  const [selectedGroup, setSelectedGroup] = useState<string>('all')
  const [activePhoto, setActivePhoto] = useState<PublicGalleryPhoto | null>(null)

  useEffect(() => {
    let alive = true
    void fetchPublicGallery()
      .then((next) => {
        if (alive) setData(next)
      })
      .finally(() => {
        if (alive) setSyncing(false)
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!activePhoto) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePhoto(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activePhoto])

  const standalonePhotos = data.photos.filter((p) => !p.group_id)
  const visibleGroups =
    selectedGroup === 'all'
      ? data.groups
      : selectedGroup === 'standalone'
        ? []
        : data.groups.filter((g) => g.id === selectedGroup)

  return (
    <>
      <PageHero
        eyebrow="Gallery"
        title="Learning, friendship and discovery."
        copy="Browse event albums and everyday moments from Wesley Nur & Pri—from Fishing Day excursions to classroom breakthroughs."
      />

      <section className="hp-section-wrap">
        {syncing && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: '#651271', fontSize: '0.86rem', fontWeight: 700 }} role="status">
            <Spinner aria-hidden="true" /> Loading latest school albums…
          </div>
        )}
        <div className="hp-gallery-filters" role="tablist" aria-label="Filter gallery albums">
          <button
            type="button"
            role="tab"
            aria-selected={selectedGroup === 'all'}
            className={selectedGroup === 'all' ? 'hp-filter-pill active' : 'hp-filter-pill'}
            onClick={() => setSelectedGroup('all')}
          >
            All albums ({data.photos.length})
          </button>
          {data.groups.map((group) => {
            const count = data.photos.filter((p) => p.group_id === group.id).length
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={selectedGroup === group.id}
                className={selectedGroup === group.id ? 'hp-filter-pill active' : 'hp-filter-pill'}
                onClick={() => setSelectedGroup(group.id)}
              >
                {group.title} ({count})
              </button>
            )
          })}
          {standalonePhotos.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={selectedGroup === 'standalone'}
              className={selectedGroup === 'standalone' ? 'hp-filter-pill active' : 'hp-filter-pill'}
              onClick={() => setSelectedGroup('standalone')}
            >
              More moments ({standalonePhotos.length})
            </button>
          )}
        </div>

        <div className="hp-gallery-albums">
          {visibleGroups.map((group) => {
            const groupPhotos = data.photos.filter((p) => p.group_id === group.id)
            if (groupPhotos.length === 0) return null
            return (
              <div key={group.id} className="hp-scallop-card hp-album-section">
                <div className="hp-album-header">
                  <div>
                    <div className="hp-album-badges">
                      <span className="hp-section-eyebrow">
                        <Images size={13} style={{ marginRight: 6 }} aria-hidden="true" />
                        Album · {groupPhotos.length} photo{groupPhotos.length === 1 ? '' : 's'}
                      </span>
                      {group.event_date && <span className="hp-stage-pill">{group.event_date}</span>}
                    </div>
                    <h2 className="hp-heading">{group.title}</h2>
                    {group.description && <p className="hp-copy">{group.description}</p>}
                  </div>
                </div>

                <div className="hp-gallery-grid">
                  {groupPhotos.map((item, index) => (
                    <Reveal key={item.id} className={groupPhotos.length >= 3 && index === 0 ? 'gallery-wide' : ''}>
                      <figure>
                        <button
                          type="button"
                          className="hp-gallery-trigger"
                          aria-label={`View photo: ${item.title}`}
                          onClick={() => setActivePhoto(item)}
                        >
                          <img src={item.image_url} alt={item.caption || item.title} loading={index > 1 ? 'lazy' : 'eager'} />
                          <figcaption>
                            <span>{item.category}</span>
                            <strong>{item.title}</strong>
                          </figcaption>
                        </button>
                      </figure>
                    </Reveal>
                  ))}
                </div>
              </div>
            )
          })}

          {(selectedGroup === 'all' || selectedGroup === 'standalone') && standalonePhotos.length > 0 && (
            <div className="hp-scallop-card hp-album-section">
              <div className="hp-album-header">
                <div>
                  <span className="hp-section-eyebrow">School life</span>
                  <h2 className="hp-heading">More school moments</h2>
                </div>
              </div>
              <div className="hp-gallery-grid">
                {standalonePhotos.map((item, index) => (
                  <Reveal key={item.id}>
                    <figure>
                      <button
                        type="button"
                        className="hp-gallery-trigger"
                        aria-label={`View photo: ${item.title}`}
                        onClick={() => setActivePhoto(item)}
                      >
                        <img src={item.image_url} alt={item.caption || item.title} loading={index > 1 ? 'lazy' : 'eager'} />
                        <figcaption>
                          <span>{item.category}</span>
                          <strong>{item.title}</strong>
                        </figcaption>
                      </button>
                    </figure>
                  </Reveal>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {activePhoto && (
        <div
          className="hp-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onClick={() => setActivePhoto(null)}
        >
          <div className="hp-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="hp-lightbox-close"
              aria-label="Close photo preview"
              onClick={() => setActivePhoto(null)}
            >
              <X size={20} />
            </button>
            <img src={activePhoto.image_url} alt={activePhoto.caption || activePhoto.title} />
            <div className="hp-lightbox-caption">
              <span className="hp-stage-pill">{activePhoto.category}</span>
              <h3>{activePhoto.title}</h3>
              {activePhoto.caption && <p>{activePhoto.caption}</p>}
            </div>
          </div>
        </div>
      )}

      <PageCta />
    </>
  )
}

export function MissionVisionPage() {
  usePageMeta('Mission and vision', 'Read Wesley’s provisional mission, vision and core commitments.')

  return (
    <>
      <PageHero
        eyebrow="Mission & vision"
        title="Learning with purpose. Living with character."
        copy="Our direction is simple: help every child build the knowledge, confidence and values to contribute well."
      />

      <section className="hp-section-wrap hp-mission-grid">
        <Reveal>
          <article className="hp-scallop-purple hp-mission-card">
            <span className="hp-badge-num tone-1">01</span>
            <Quote size={32} color="#FFE55C" aria-hidden="true" />
            <p>
              To nurture confident, disciplined and curious learners through excellent teaching, attentive care and a community grounded in service.
            </p>
            <h2>Our mission</h2>
          </article>
        </Reveal>

        <Reveal>
          <article className="hp-scallop-card hp-mission-card">
            <span className="hp-badge-num tone-0">02</span>
            <Quote size={32} color="#651271" aria-hidden="true" />
            <p>
              To be a trusted nursery and primary school where children flourish academically and grow into thoughtful, capable citizens.
            </p>
            <h2>Our vision</h2>
          </article>
        </Reveal>
      </section>

      <section className="hp-section-wrap">
        <div className="hp-scallop-card hp-promise-card">
          <span className="hp-promise-icon" aria-hidden="true">
            <Users size={32} />
          </span>
          <div>
            <p className="hp-section-eyebrow">Our promise to families</p>
            <h2 className="hp-heading">We will know your child, communicate clearly and keep learning purposeful.</h2>
          </div>
        </div>
      </section>

      <PageCta />
    </>
  )
}

export function ContactPage() {
  usePageMeta('Contact', 'Contact Wesley Nursery and Primary School or arrange a school visit.')
  const [errors, setErrors] = useState<Record<string, string>>({})

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') || '').trim()
    const email = String(data.get('email') || '').trim()
    const message = String(data.get('message') || '').trim()
    const next: Record<string, string> = {}
    if (!name) next.name = 'Please enter your name.'
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.'
    if (message.length < 10) next.message = 'Tell us a little more (at least 10 characters).'
    setErrors(next)
    if (Object.keys(next).length) return
    const subject = encodeURIComponent(`Website enquiry from ${name}`)
    const body = encodeURIComponent(`${message}\n\nReply to: ${email}`)
    window.location.href = `mailto:${contact.email}?subject=${subject}&body=${body}`
    toast.success('Your email app is opening. The website has not stored your message.')
  }

  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Let’s talk about your child’s next step."
        copy="Ask a question, arrange a visit or begin an admission enquiry. We would be glad to hear from you."
      />

      <section className="hp-section-wrap">
        <div className="hp-scallop-card hp-contact-grid">
          <div>
            <p className="hp-section-eyebrow">School office</p>
            <h2 className="hp-heading">We’re here to help.</h2>
            <p className="hp-copy">
              These contact details are placeholders in this first release and must be confirmed before launch.
            </p>
            <div className="hp-contact-list">
              <a className="hp-contact-row" href={`tel:${contact.phone.replace(/\s/g, '')}`}>
                <span className="hp-icon-pill" aria-hidden="true"><Phone size={16} /></span>
                <span><small>Call us</small>{contact.phone}</span>
              </a>
              <a className="hp-contact-row" href={`mailto:${contact.email}`}>
                <span className="hp-icon-pill" aria-hidden="true"><Mail size={16} /></span>
                <span><small>Email us</small>{contact.email}</span>
              </a>
              <div className="hp-contact-row">
                <span className="hp-icon-pill" aria-hidden="true"><MapPin size={16} /></span>
                <span><small>Visit us</small>{contact.address}</span>
              </div>
              <div className="hp-contact-row">
                <span className="hp-icon-pill" aria-hidden="true"><Clock3 size={16} /></span>
                <span><small>Office hours</small>{contact.officeHours}</span>
              </div>
            </div>
          </div>

          <div className="hp-form-card">
            <p className="hp-section-eyebrow">Send an enquiry</p>
            <h2>Start a conversation.</h2>
            <p className="hp-copy">This form opens your email app; it does not save data yet.</p>
            <form onSubmit={submit} noValidate>
              <label>
                Name
                <Input name="name" autoComplete="name" aria-invalid={Boolean(errors.name)} />
                {errors.name && <span role="alert">{errors.name}</span>}
              </label>
              <label>
                Email
                <Input name="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} />
                {errors.email && <span role="alert">{errors.email}</span>}
              </label>
              <label className="full">
                Phone <small>(optional)</small>
                <Input name="phone" type="tel" autoComplete="tel" />
              </label>
              <label className="full">
                How can we help?
                <Textarea name="message" aria-invalid={Boolean(errors.message)} />
                {errors.message && <span role="alert">{errors.message}</span>}
              </label>
              <button type="submit" className="hp-btn-green">
                Open email enquiry <Mail size={16} />
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  )
}

export function NotFoundPage() {
  usePageMeta('Page not found', 'The requested Wesley page could not be found.')

  return (
    <section className="hp-not-found">
      <span className="hp-not-found-code" aria-hidden="true">404</span>
      <p className="hp-section-eyebrow">Page not found</p>
      <h1>Let’s get you back to school.</h1>
      <p>The page you followed may have moved or does not exist.</p>
      <Link className="hp-btn-green" to="/">
        <ArrowLeft size={17} /> Return home
      </Link>
    </section>
  )
}
