export type DashboardMetric = {
  label: string
  value: string
  detail?: string
  tone: 'amber' | 'blue' | 'green' | 'violet' | 'red' | 'slate'
  icon: 'pupils' | 'teachers' | 'classes' | 'fees' | 'outstanding' | 'debt' | 'left'
}

export type ClassFeeSummary = {
  className: string
  paid: number
  expected: number
}
