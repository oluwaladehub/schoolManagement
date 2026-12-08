import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Mail, MapPin, Menu, Phone, X } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { WesleyBubblyLogo } from '@/components/home/HomeDoodles'
import { localContent, portalUrls } from '@/content/local-content'
import '@/styles/home-playful.css'

const { contact, navigation, school } = localContent

export function SiteLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="site-shell home-playful">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="hp-header">
        <div className="hp-header-inner">
          <Link className="hp-brand" to="/" aria-label={school.fullName} onClick={() => setMenuOpen(false)}>
            <WesleyBubblyLogo variant="light" />
          </Link>
          <button
            type="button"
            className="hp-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <span className="sr-only">Toggle navigation</span>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <nav id="primary-nav" className={menuOpen ? 'hp-nav open' : 'hp-nav'} aria-label="Primary navigation">
            <div className="hp-nav-links">
              {navigation.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={() => setMenuOpen(false)}>
                  {item.label}
                </NavLink>
              ))}
            </div>
            <a className="hp-nav-cta" href={portalUrls.student}>
              Result portal <ArrowUpRight size={15} />
            </a>
          </nav>
        </div>
      </header>

      <main id="main-content">{children}</main>

      <footer className="hp-footer">
        <div className="hp-footer-inner">
          <div className="hp-footer-brand">
            <Link className="hp-brand" to="/" aria-label={school.fullName}>
              <WesleyBubblyLogo variant="dark" />
            </Link>
            <p>{school.motto}. {school.description}</p>
            <div className="hp-social-row">
              <a className="hp-icon-pill" href={`tel:${contact.phone.replace(/\s/g, '')}`} aria-label="Call school office">
                <Phone size={15} />
              </a>
              <a className="hp-icon-pill" href={`mailto:${contact.email}`} aria-label="Email school office">
                <Mail size={15} />
              </a>
              <Link className="hp-icon-pill" to="/contact" aria-label="Visit school contact page">
                <MapPin size={15} />
              </Link>
            </div>
          </div>

          <div className="hp-footer-col">
            <strong>Explore</strong>
            <Link to="/">Home</Link>
            <Link to="/about">About us</Link>
            <Link to="/academics">Academics</Link>
            <Link to="/admission">Admissions</Link>
            <Link to="/gallery">Gallery</Link>
            <Link to="/mission-vision">Mission &amp; vision</Link>
          </div>

          <div className="hp-footer-col">
            <strong>School Resources</strong>
            <Link to="/admission/fees">School fees</Link>
            <Link to="/admission/calendar">School calendar</Link>
            <a href={portalUrls.student}>Student results</a>
            <a href={portalUrls.teacher}>Teacher portal</a>
            <a href={portalUrls.secretary}>Secretary portal</a>
            <a href={portalUrls.admin}>Admin portal</a>
          </div>

          <div className="hp-footer-col">
            <strong>Contact</strong>
            <a className="hp-footer-contact-item" href={`tel:${contact.phone.replace(/\s/g, '')}`}>
              <span className="hp-icon-pill" aria-hidden="true"><Phone size={14} /></span>
              <span>{contact.phone}</span>
            </a>
            <a className="hp-footer-contact-item" href={`mailto:${contact.email}`}>
              <span className="hp-icon-pill" aria-hidden="true"><Mail size={14} /></span>
              <span>{contact.email}</span>
            </a>
            <div className="hp-footer-contact-item">
              <span className="hp-icon-pill" aria-hidden="true"><MapPin size={14} /></span>
              <span>{contact.address}</span>
            </div>
          </div>
        </div>

        <div className="hp-footer-bottom">
          <span>© {new Date().getFullYear()} {school.fullName}.</span>
          <span>{contact.officeHours}</span>
        </div>
      </footer>
    </div>
  )
}
