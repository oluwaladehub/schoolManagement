import { ArrowLeft, ArrowRight, Play } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  GreenArcDoodle,
  HeroZigzagDivider,
  OverlappingRingsDoodle,
  PinkRingDoodle,
  SparkleStarDoodle,
  StarburstSealDoodle,
  SunburstRaysDoodle,
  ZigzagSquiggleDoodle,
} from '@/components/home/HomeDoodles'
import { localContent } from '@/content/local-content'

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=1600&q=85'

const offerSlides = localContent.gallery.slice(0, 4)

const testimonials = [
  {
    quote: '“The classroom lessons are so engaging. My seven-year-old looks forward to school every morning and loves sharing what she learned.”',
    name: 'Mrs. Adebayo',
    role: 'Parent of Primary 2 pupil',
    avatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=200&q=80',
  },
  {
    quote: '“Wesley teachers truly notice every child. We always know how our son is progressing, and his reading confidence has grown remarkably.”',
    name: 'Mr. Okafor',
    role: 'Parent of Primary 4 pupil',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
  },
  {
    quote: '“Warmth, discipline and joy all in one place. From nursery rhymes to numeracy, our daughter has blossomed in a safe, caring community.”',
    name: 'Mrs. Ibrahim',
    role: 'Parent of Nursery 2 pupil',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80',
  },
  {
    quote: '“Clear communication with parents and steady academic standards made choosing Wesley the best decision for our family.”',
    name: 'Mr. Mensah',
    role: 'Parent of Primary 5 pupil',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
  },
]

const avatarStack = [
  'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=120&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=120&q=80',
]

const CLOUD_PATH =
  'M142,402 C68,402 28,346 42,278 C52,226 88,184 140,168 C156,94 226,48 308,60 C350,66 386,88 412,118 C452,66 520,42 588,58 C652,74 698,120 714,176 C744,162 782,162 814,178 C876,208 898,278 872,338 C848,392 794,414 734,408 C692,404 656,386 620,396 C572,410 520,426 462,418 C410,410 368,390 318,404 C258,420 196,402 142,402 Z'

const CLOUD_ACCENT_ARC =
  'M64,234 C86,136 176,34 294,32 C340,31 378,44 408,70'

export default function HomePage() {
  const reducedMotion = useReducedMotion()
  const [offerIndex, setOfferIndex] = useState(0)
  const [testiIndex, setTestiIndex] = useState(0)

  const activeOffer = offerSlides[offerIndex]
  const totalTesti = testimonials.length
  const prevTesti = testimonials[(testiIndex - 1 + totalTesti) % totalTesti]
  const currentTesti = testimonials[testiIndex]
  const nextTesti = testimonials[(testiIndex + 1) % totalTesti]

  return (
    <>
      {/* 1. Deep Purple Playful Hero + Grounded Cloud Photo Straddling Zigzag Seam */}
      <section className="hp-hero">
        <div className="hp-hero-backdrop" aria-hidden="true">
          <HeroZigzagDivider />
        </div>

        <SparkleStarDoodle className="hp-doodle-star" />
        <SunburstRaysDoodle className="hp-doodle-rays" />

        <motion.div
          className="hp-hero-inner"
          initial={reducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1>Welcome to Wesley Nur &amp; Pri</h1>
          <p className="hp-hero-sub">
            Turning everyday curiosity into joyful learning with thoughtful lessons, caring teachers and strong character for Nursery to Primary 6.
          </p>
          <div className="hp-hero-actions">
            <Link className="hp-btn-green" to="/admission">
              Explore admissions <ArrowRight size={17} />
            </Link>
            <Link className="hp-btn-photo-pill" to="/about">
              <span className="hp-pill-thumb" aria-hidden="true">
                <Play size={14} fill="currentColor" />
              </span>
              Discover our school
            </Link>
          </div>
        </motion.div>

        <div className="hp-cloud-stage">
          <svg
            className="hp-cloud-svg"
            viewBox="0 0 920 440"
            role="img"
            aria-label="Joyful Wesley primary school pupils learning and smiling together"
          >
            <defs>
              <clipPath id="hp-cloud-mask">
                <path d={CLOUD_PATH} />
              </clipPath>
            </defs>
            <path
              d={CLOUD_ACCENT_ARC}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <image
              href={HERO_IMAGE}
              x="0"
              y="0"
              width="920"
              height="440"
              preserveAspectRatio="xMidYMid slice"
              clipPath="url(#hp-cloud-mask)"
            />
          </svg>
        </div>
      </section>

      {/* 2. What We Offer For Students (Soft Grey Scalloped Card) */}
      <section className="hp-section-wrap" aria-labelledby="offer-heading">
        <motion.div
          className="hp-scallop-card hp-offer-grid"
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
        >
          <div className="hp-offer-photo-card">
            <motion.img
              key={activeOffer.src}
              src={activeOffer.src}
              alt={activeOffer.alt}
              initial={reducedMotion ? false : { opacity: 0.4, scale: 1.03 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            />
            <div className="hp-offer-dots" role="tablist" aria-label="Student learning highlights">
              {offerSlides.map((slide, index) => (
                <button
                  key={slide.title}
                  type="button"
                  role="tab"
                  aria-selected={index === offerIndex}
                  aria-label={`Show highlight: ${slide.title}`}
                  className={index === offerIndex ? 'active' : ''}
                  onClick={() => setOfferIndex(index)}
                />
              ))}
            </div>
          </div>

          <div>
            <h2 id="offer-heading" className="hp-heading">
              What we offer for students
            </h2>
            <p className="hp-copy">
              Our carefully designed nursery and primary activities help children grow their minds, build confidence and fall in love with learning every day.
            </p>

            <div className="hp-pill-cluster">
              <span className="hp-offer-pill hp-pill-green">Interactive Lessons</span>
              <span className="hp-sticker-avatar yellow" aria-hidden="true">
                <img
                  src="https://images.unsplash.com/photo-1546410531-bb4caa6b424d?auto=format&fit=crop&w=180&q=80"
                  alt=""
                />
              </span>
              <span className="hp-offer-pill hp-pill-white">Progress Tracking For Parents</span>
              <span className="hp-offer-pill hp-pill-purple">Safe, Caring Environment</span>
              <span className="hp-sticker-avatar pink" aria-hidden="true">
                <img
                  src="https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=180&q=80"
                  alt=""
                />
              </span>
              <span className="hp-offer-pill hp-pill-yellow">Creative Play &amp; Activities</span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 3. Discover a World of Wonder & Learning (Soft Grey Scalloped Card) */}
      <section className="hp-section-wrap" aria-labelledby="wonder-heading">
        <motion.div
          className="hp-scallop-card hp-wonder-grid"
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
        >
          <div>
            <h2 id="wonder-heading" className="hp-heading">
              Discover a world of wonder &amp; learning
            </h2>
            <p className="hp-copy">
              Our lessons are crafted by dedicated teachers who nurture literacy, numeracy, curiosity and strong character—helping every child build lasting habits from early years to Primary 6.
            </p>

            <div className="hp-wonder-cta-row">
              <Link className="hp-btn-green" to="/about">
                About us <ArrowRight size={16} />
              </Link>
              <div className="hp-stat-callout">
                <strong>Nursery – Primary 6</strong>
                <span>Caring academic foundation</span>
              </div>
            </div>

            <div className="hp-trust-strip">
              <div className="hp-avatar-stack" aria-hidden="true">
                {avatarStack.map((src) => (
                  <img key={src} src={src} alt="" />
                ))}
              </div>
              <p>Trusted by Wesley families &amp; dedicated educators</p>
            </div>
          </div>

          <div className="hp-wonder-media">
            <PinkRingDoodle className="hp-wonder-pink-ring" />
            <GreenArcDoodle className="hp-wonder-green-arc" />
            <img
              className="hp-wonder-photo"
              src="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85"
              alt="Wesley teachers guiding primary school pupils during a lesson"
            />
          </div>
        </motion.div>
      </section>

      {/* 4. Parent Testimonials — 1 Centered Scalloped Stamp Card + 2 Tilted Peeking Side Cards */}
      <section className="hp-testimonials-band" aria-labelledby="testimonials-heading">
        <div className="hp-testimonials-header">
          <OverlappingRingsDoodle className="hp-testi-rings" />
          <SparkleStarDoodle className="hp-testi-star" />
          <h2 id="testimonials-heading" className="hp-heading">
            What our parents are saying
          </h2>
          <p className="hp-copy">
            We believe every child deserves joyful, meaningful learning experiences. Here is how families describe life at Wesley.
          </p>
        </div>

        <div className="hp-testi-stage">
          {/* Left peeking tilted card */}
          <div className="hp-testi-peek left" aria-hidden="true">
            <div className="hp-stamp-outer">
              <div className="hp-stamp-inner">
                <p className="hp-quote-text">{prevTesti.quote}</p>
                <div className="hp-quote-meta">
                  <div className="hp-quote-author">
                    <strong>{prevTesti.name}</strong>
                    <span>{prevTesti.role}</span>
                  </div>
                  <div className="hp-quote-avatar pink">
                    <img src={prevTesti.avatar} alt="" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Center featured scalloped card */}
          <div className="hp-testi-featured" aria-live="polite">
            <div className="hp-stamp-outer hp-stamp-featured">
              <motion.article
                key={currentTesti.name}
                className="hp-stamp-inner hp-stamp-inner-featured"
                initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.32, ease: 'easeOut' }}
              >
                <p className="hp-quote-text">{currentTesti.quote}</p>
                <div className="hp-quote-meta">
                  <div className="hp-quote-author">
                    <strong>{currentTesti.name}</strong>
                    <span>{currentTesti.role}</span>
                  </div>
                  <div className="hp-quote-avatar" aria-hidden="true">
                    <img src={currentTesti.avatar} alt="" />
                  </div>
                </div>
              </motion.article>
            </div>
          </div>

          {/* Right peeking tilted card */}
          <div className="hp-testi-peek right" aria-hidden="true">
            <div className="hp-stamp-outer">
              <div className="hp-stamp-inner">
                <p className="hp-quote-text">{nextTesti.quote}</p>
                <div className="hp-quote-meta">
                  <div className="hp-quote-author">
                    <strong>{nextTesti.name}</strong>
                    <span>{nextTesti.role}</span>
                  </div>
                  <div className="hp-quote-avatar">
                    <img src={nextTesti.avatar} alt="" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hp-carousel-controls">
          <button
            type="button"
            className="hp-testi-arrow prev"
            aria-label="Previous testimonial"
            onClick={() => setTestiIndex((i) => (i - 1 + totalTesti) % totalTesti)}
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            className="hp-testi-arrow next"
            aria-label="Next testimonial"
            onClick={() => setTestiIndex((i) => (i + 1) % totalTesti)}
          >
            <ArrowRight size={18} />
          </button>
        </div>
      </section>

      {/* 5. Bottom Deep Purple Scalloped CTA Banner */}
      <section className="hp-section-wrap" aria-labelledby="cta-heading">
        <motion.div
          className="hp-scallop-purple hp-cta-banner"
          initial={reducedMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
        >
          <StarburstSealDoodle className="hp-cta-seal" />
          <ZigzagSquiggleDoodle className="hp-cta-squiggle" />

          <div className="hp-cta-inner">
            <h2 id="cta-heading">Your child&apos;s learning journey starts today!</h2>
            <p>
              Visit our campus, meet our teachers and discover how Wesley Nur &amp; Pri helps every young learner flourish with confidence.
            </p>
            <div className="hp-cta-actions">
              <Link className="hp-btn-green" to="/admission">
                Start admission enquiry <ArrowRight size={17} />
              </Link>
              <div className="hp-cta-social">
                <div className="hp-avatar-stack" aria-hidden="true">
                  {avatarStack.map((src) => (
                    <img key={`cta-${src}`} src={src} alt="" />
                  ))}
                </div>
                <span>Admissions open for Nursery &amp; Primary</span>
              </div>
            </div>
          </div>
        </motion.div>
      </section>
    </>
  )
}
