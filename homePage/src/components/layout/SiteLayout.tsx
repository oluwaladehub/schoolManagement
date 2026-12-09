import { useState, type ReactNode } from 'react'
import { ArrowUpRight, GraduationCap, Mail, MapPin, Menu, Phone, ShieldCheck, UserCheck, Users, X } from 'lucide-react'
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
          </nav>
        </div>
      </header>

      <main id="main-content">{children}</main>

      <footer className="hp-footer">
        <div className="hp-footer-portals-bar">
          <div className="hp-footer-portals-inner">
            <span className="hp-footer-portals-label">School Portals</span>
            <div className="hp-footer-portals-pills">
              <a className="hp-portal-pill" href={portalUrls.student} target="_blank" rel="noopener noreferrer">
                <GraduationCap size={16} aria-hidden="true" />
                <span>Student results</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
              <a className="hp-portal-pill" href={portalUrls.teacher} target="_blank" rel="noopener noreferrer">
                <Users size={16} aria-hidden="true" />
                <span>Teacher portal</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
              <a className="hp-portal-pill" href={portalUrls.secretary} target="_blank" rel="noopener noreferrer">
                <UserCheck size={16} aria-hidden="true" />
                <span>Secretary portal</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
              <a className="hp-portal-pill" href={portalUrls.admin} target="_blank" rel="noopener noreferrer">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Admin portal</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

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
            <Link to="/gallery">Gallery</Link>
            <Link to="/mission-vision">Mission &amp; vision</Link>
          </div>

          <div className="hp-footer-col">
            <strong>Admissions</strong>
            <Link to="/admission">How to apply</Link>
            <Link to="/admission/fees">School fees</Link>
            <Link to="/admission/calendar">School calendar</Link>
            <Link to="/contact">Contact office</Link>
          </div>

          <div className="hp-footer-col hp-footer-office-card">
            <strong>School Office</strong>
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
          <span className="hp-footer-motto-pill">{contact.officeHours}</span>
        </div>
      </footer>
    </div>
  )
}
