import type { SchoolContext } from './lib/school-api'
export type SecretaryProfile = { id: string; display_name: string; email: string | null }
export type SecretaryPage = 'dashboard' | 'students' | 'staff' | 'fees' | 'old-debt' | 'subjects' | 'guardians' | 'results' | 'gallery'
export type WorkspaceProps = { context: SchoolContext; profile: SecretaryProfile; revision: number; refresh: () => void; navigate: (page: SecretaryPage) => void }
