import type { SiteContent } from '@/types/site'

export const localContent: SiteContent = {
  school: {
    name: 'Wesley Nur & Pri',
    fullName: 'Wesley Nursery and Primary School',
    motto: 'Knowledge, character and service',
    description: 'A caring nursery and primary school where purposeful teaching helps every learner flourish.',
  },
  contact: {
    email: 'info@wesleynurpri.edu',
    phone: '0900 000 0000',
    address: 'School address to be confirmed',
    officeHours: 'Monday–Friday, 8:00 AM–4:00 PM',
    isPlaceholder: true,
  },
  navigation: [
    { label: 'Home', to: '/' },
    { label: 'About', to: '/about' },
    { label: 'Academics', to: '/academics', children: [{ label: 'School calendar', to: '/admission/calendar' }] },
    { label: 'Admissions', to: '/admission', children: [{ label: 'School fees', to: '/admission/fees' }] },
    { label: 'Gallery', to: '/gallery' },
    { label: 'Contact', to: '/contact' },
  ],
  programmes: [
    { name: 'Early Years', stage: 'Nursery 1–2', summary: 'A playful, language-rich start that turns curiosity into confident learning habits.', focus: ['Early literacy', 'Number confidence', 'Creative play', 'Social development'] },
    { name: 'Lower Primary', stage: 'Primary 1–3', summary: 'Strong foundations in reading, writing, numeracy and discovery across the curriculum.', focus: ['Fluent reading', 'Core numeracy', 'Scientific enquiry', 'Character habits'] },
    { name: 'Upper Primary', stage: 'Primary 4–6', summary: 'Increasing independence, deeper subject knowledge and preparation for the next stage.', focus: ['Critical thinking', 'Clear communication', 'Leadership', 'Secondary readiness'] },
  ],
  fees: [
    { className: 'Nursery classes', tuition: 'Contact the school office', registration: 'Confirmed during admission', note: 'Final fee schedules will be published after administrative approval.' },
    { className: 'Primary 1–3', tuition: 'Contact the school office', registration: 'Confirmed during admission', note: 'Ask about books, uniforms and optional activities.' },
    { className: 'Primary 4–6', tuition: 'Contact the school office', registration: 'Confirmed during admission', note: 'Graduation-related charges, where applicable, are communicated separately.' },
  ],
  calendar: [
    { date: '09', month: 'SEP', title: 'First term begins', category: 'Academic', detail: 'Pupils return for orientation and the start of classroom activities.' },
    { date: '04', month: 'OCT', title: 'Family welcome morning', category: 'Community', detail: 'An opportunity for families to meet teachers and learn about the term ahead.' },
    { date: '25', month: 'OCT', title: 'Mid-term break', category: 'Holiday', detail: 'A short learning pause. The school office remains available on reduced hours.' },
    { date: '16', month: 'NOV', title: 'Admissions open day', category: 'Admissions', detail: 'Tour learning spaces and discuss placement with the school team.' },
    { date: '06', month: 'DEC', title: 'End-of-term showcase', category: 'Community', detail: 'A celebration of pupils’ learning, creativity and progress.' },
  ],
  gallery: [
    { src: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85', alt: 'Teacher supporting pupils during a classroom lesson', title: 'Learning together', category: 'Classroom' },
    { src: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1200&q=85', alt: 'Children taking part in an early years activity', title: 'Curious beginnings', category: 'Early years' },
    { src: 'https://images.unsplash.com/photo-1588072432836-e10032774350?auto=format&fit=crop&w=1200&q=85', alt: 'Young learners working together at a table', title: 'Growing confidence', category: 'Primary' },
    { src: 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?auto=format&fit=crop&w=1200&q=85', alt: 'Pupil reading in a bright classroom', title: 'A culture of reading', category: 'Literacy' },
    { src: 'https://images.unsplash.com/photo-1596464716127-f2a82984de30?auto=format&fit=crop&w=1200&q=85', alt: 'Children using colourful learning materials', title: 'Learning through discovery', category: 'Activities' },
    { src: 'https://images.unsplash.com/photo-1594608661623-aa0bd3a69d98?auto=format&fit=crop&w=1200&q=85', alt: 'School children smiling together outdoors', title: 'Friendship and belonging', category: 'Community' },
  ],
}

export const portalUrls = {
  admin: import.meta.env.VITE_ADMIN_APP_URL || 'http://localhost:5174',
  secretary: import.meta.env.VITE_SECRETARY_APP_URL || 'http://localhost:5175',
  teacher: import.meta.env.VITE_TEACHER_APP_URL || 'http://localhost:5176',
  student: import.meta.env.VITE_STUDENT_APP_URL || 'http://localhost:5177',
}
