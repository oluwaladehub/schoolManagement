import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '@/App'

function renderRoute(route: string) {
  return render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>)
}

describe('public website', () => {
  it('renders the homepage and portal destination', async () => {
    const { container } = renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 10_000 })).toHaveTextContent(/welcome to wesley nur & pri/i)
    expect(screen.getByRole('link', { name: /student results/i })).toHaveAttribute('href', 'http://localhost:5177')
    expect((await axe(container)).violations).toHaveLength(0)
  }, 15_000)

  it('renders a direct public route', async () => {
    renderRoute('/academics')
    expect(await screen.findByText(/strong foundations/i, { selector: 'h1' })).toBeInTheDocument()
  })

  it('renders the not-found page', async () => {
    renderRoute('/missing-page')
    expect(await screen.findByRole('heading', { name: /back to school/i })).toBeInTheDocument()
  })

  it('validates the contact form before opening email', async () => {
    renderRoute('/contact')
    const submit = await screen.findByRole('button', { name: /open email enquiry/i })
    await userEvent.click(submit)
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(3))
  })
})
