export type SchoolIdentity = {
  name: string
  fullName: string
  motto: string
  description: string
}

export type ContactDetails = {
  email: string
  phone: string
  address: string
  officeHours: string
  isPlaceholder: boolean
}

export type PublicNavigation = {
  label: string
  to: string
  children?: Array<{ label: string; to: string }>
}

export type AcademicProgramme = {
  name: string
  stage: string
  summary: string
  focus: string[]
}

export type FeeDisplay = {
  className: string
  tuition: string
  registration: string
  note: string
}

export type CalendarEntry = {
  date: string
  month: string
  title: string
  category: 'Academic' | 'Holiday' | 'Community' | 'Admissions'
  detail: string
}

export type GalleryItem = {
  src: string
  alt: string
  title: string
  category: string
}

export type SiteContent = {
  school: SchoolIdentity
  contact: ContactDetails
  navigation: PublicNavigation[]
  programmes: AcademicProgramme[]
  fees: FeeDisplay[]
  calendar: CalendarEntry[]
  gallery: GalleryItem[]
}
