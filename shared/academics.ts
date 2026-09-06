// Wesley's existing grade bands, applied only to recorded scores.
export function grade(total: number | null): string {
  if (total === null || !Number.isFinite(total) || total < 0 || total > 100) return '—'
  return total >= 80 ? 'A' : total >= 60 ? 'B' : total >= 50 ? 'C' : total >= 40 ? 'D' : 'E'
}

export function resultScores(ca: string, exam: string): { ca: number; exam: number; total: number } {
  if (ca.trim() === '' || exam.trim() === '') throw new Error('Enter both CA and exam scores. A missing score is not zero.')
  const a = Number(ca), b = Number(exam)
  if (!Number.isInteger(a) || a < 0 || a > 40 || !Number.isInteger(b) || b < 0 || b > 60) throw new Error('CA must be a whole number from 0–40 and exam from 0–60.')
  return { ca: a, exam: b, total: a + b }
}
