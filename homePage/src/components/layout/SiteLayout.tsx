import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { localContent, portalUrls } from '@/content/local-content'

const { contact, navigation, school } = localContent

export function SiteLayout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="announcement">
        <span>Admissions are open for nursery and primary classes</span>
        <Link to="/admission">Begin your journey <ArrowUpRight size={14} /></Link>
      </div>
      <header className="site-header">
        <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark" aria-hidden="true">W</span>
          <span><strong>{school.name}</strong><small>{school.fullName}</small></span>
        </Link>
        <button className="menu-button" aria-expanded={menuOpen} aria-controls="primary-nav" onClick={() => setMenuOpen(!menuOpen)}>
          <span className="sr-only">Toggle navigation</span>{menuOpen ? <X /> : <Menu />}
        </button>
        <nav id="primary-nav" className={menuOpen ? 'nav open' : 'nav'} aria-label="Primary navigation">
          {navigation.map((item) => <NavLink key={item.to} to={item.to} onClick={() => setMenuOpen(false)}>{item.label}</NavLink>)}
          <a className="nav-portal" href={portalUrls.student}>Result portal <ArrowUpRight size={15} /></a>
        </nav>
      </header>
      <main id="main-content">{children}</main>
      <footer className="site-footer">
        <div className="footer-brand"><span className="brand-mark">W</span><div><strong>{school.name}</strong><p>{school.motto}</p></div></div>
        <div><strong>Explore</strong><Link to="/about">Our school</Link><Link to="/academics">Academics</Link><Link to="/admission">Admissions</Link></div>
        <div><strong>School office</strong><a href={`tel:${contact.phone.replace(/\s/g, '')}`}>{contact.phone}</a><a href={`mailto:${contact.email}`}>{contact.email}</a></div>
        <div><strong>Portals</strong><a href={portalUrls.student}>Student results</a><a href={portalUrls.teacher}>Teacher portal</a><a href={portalUrls.secretary}>Secretary portal</a><a href={portalUrls.admin}>Admin portal</a></div>
        <p className="footer-note">© {new Date().getFullYear()} {school.fullName}. Draft contact details.</p>
      </footer>
    </div>
  )
}
