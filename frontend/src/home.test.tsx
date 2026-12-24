import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { HomePage } from './pages/HomePage'

describe('HomePage introduction', () => {
  it('introduces the project positioning and entry points', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: /把学习、实作与经验/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '不是又一个课程列表，而是能持续使用的个人学习系统' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '三主一辅：知道为什么，也做得出结果' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '从 LLM 核心出发，逐步扩展成个人知识 OS' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '从一条笔记、一个单元开始' }),
    ).toBeInTheDocument()

    expect(screen.getByRole('link', { name: '进入学习空间 →' })).toHaveAttribute(
      'href',
      '/spaces',
    )
    expect(screen.getByRole('link', { name: '打开今日仪表盘' })).toHaveAttribute(
      'href',
      '/dashboard',
    )
    expect(screen.getByRole('link', { name: '从学习路线开始 →' })).toHaveAttribute(
      'href',
      '/roadmap',
    )
    expect(screen.getByRole('link', { name: '写下第一条知识笔记' })).toHaveAttribute(
      'href',
      '/knowledge',
    )

    const logos = screen.getAllByAltText('LLM Camp')
    expect(logos).toHaveLength(2)
    expect(logos[0]).toHaveAttribute('src', '/logo-primary.svg')
    expect(logos[1]).toHaveAttribute('src', '/logo-dark.svg')

    expect(screen.getByText('个人知识库 Vault', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('10 + 8')).toBeInTheDocument()
    expect(screen.getByText('31')).toBeInTheDocument()
    expect(screen.getByText('32')).toBeInTheDocument()
    expect(container.querySelector('a[href="/spaces/agent-engineering"]')).not.toBeNull()
    expect(container.querySelector('a[href="/knowledge"]')).not.toBeNull()
  })
})
