type IconName = 'dashboard' | 'students' | 'search' | 'menu' | 'close' | 'logout' | 'user' | 'money' | 'warning' | 'camera' | 'plus' | 'edit' | 'refresh' | 'school' | 'arrow' | 'collapse' | 'expand'
const paths: Record<IconName, React.ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  students: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
  search: <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>, menu: <path d="M4 6h16M4 12h16M4 18h16"/>, close: <path d="m18 6-12 12M6 6l12 12"/>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/></>, user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  money: <><circle cx="12" cy="12" r="9"/><path d="M16 8.5c-.8-.9-2-1.5-4-1.5-2.2 0-4 1.1-4 3s1.8 2.7 4 3 4 1 4 3-1.8 3-4 3c-2 0-3.2-.6-4-1.5M12 5v14"/></>,
  warning: <><path d="M10.3 3.5 2.5 18a2 2 0 0 0 1.8 3h15.4a2 2 0 0 0 1.8-3L13.7 3.5a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></>,
  camera: <><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></>, plus: <path d="M12 5v14M5 12h14"/>, edit: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></>,
  refresh: <><path d="M20 7h-5V2"/><path d="M20 7a9 9 0 1 0 1 8"/></>, school: <><path d="m3 10 9-6 9 6"/><path d="M5 9v11h14V9M9 20v-6h6v6"/></>, arrow: <path d="m9 18 6-6-6-6"/>,
  collapse: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m7-5-3-3 3-3"/></>,
  expand: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m4 5 3-3-3-3"/></>,
}
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
