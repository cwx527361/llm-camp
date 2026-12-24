import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Icon } from './components/Icon'

describe('unified icon system', () => {
  it('renders a self-drawn SVG on the 24px grid with currentColor', () => {
    render(<Icon name="network" title="知识网络" size={28} className="text-sky-500" />)
    const svg = screen.getByRole('img', { name: '知识网络' })
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24')
    expect(svg).toHaveAttribute('width', '28')
    expect(svg).toHaveAttribute('height', '28')
    expect(svg).toHaveAttribute('stroke', 'currentColor')
    expect(svg).toHaveAttribute('fill', 'none')
    expect(svg).toHaveClass('text-sky-500')
    expect(svg.querySelectorAll('circle, path').length).toBeGreaterThan(0)
  })

  it('is decorative by default and does not render text glyphs', () => {
    const { container } = render(<Icon name="bot" />)
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(container.textContent).toBe('')
  })

  it('resolves legacy emoji values and unknown names safely', () => {
    const legacy = render(<Icon name={'\u{1F916}'} />)
    expect(legacy.container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(legacy.container.querySelectorAll('circle, path, rect').length).toBeGreaterThan(0)

    const unknown = render(<Icon name="not-a-real-icon" />)
    expect(unknown.container.querySelector('svg')).not.toBeNull()
  })
})
