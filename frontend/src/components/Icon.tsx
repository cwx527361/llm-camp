import type { ReactNode } from 'react'

/**
 * LLM Camp unified icon set.
 *
 * One 24px grid, rounded geometry, 1.8px stroke, currentColor.
 * Decorative by default; pass `title` when the icon carries meaning alone.
 */
const GLYPHS = {
  core: (
    <>
      <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4L12 2.8Z" />
      <circle cx="12" cy="12" r="3.1" />
      <path d="M12 8.9V5.4M14.8 13.7l2.9 1.7M9.2 13.7l-2.9 1.7" />
    </>
  ),
  sprout: (
    <>
      <path d="M12 21v-8" />
      <path d="M12 13c0-3.2 2.4-5 5.6-5 0 3.2-2.4 5-5.6 5Z" />
      <path d="M12 16.2c0-2.7-1.9-4.2-4.6-4.2 0 2.7 1.9 4.2 4.6 4.2Z" />
      <path d="M8 21h8" />
    </>
  ),
  bot: (
    <>
      <rect x="5" y="8" width="14" height="11" rx="4" />
      <path d="M12 4.5V8M5 12H3.5M19 12h1.5M9.5 16.2h5" />
      <circle cx="12" cy="3.6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="9.2" cy="13" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="13" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  network: (
    <>
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="5" cy="5.5" r="1.7" />
      <circle cx="19" cy="5.5" r="1.7" />
      <circle cx="6" cy="18.5" r="1.7" />
      <circle cx="18" cy="18.5" r="1.7" />
      <path d="m6.2 6.7 4 3.7M17.8 6.7l-4 3.7M7.2 17.2l3.2-3.3M16.8 17.2l-3.2-3.3" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
      <path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
    </>
  ),
  project: (
    <>
      <rect x="4" y="4" width="4.5" height="16" rx="1.5" />
      <rect x="9.75" y="4" width="4.5" height="11" rx="1.5" />
      <rect x="15.5" y="4" width="4.5" height="14" rx="1.5" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3.5 21 8l-9 4.5L3 8l9-4.5Z" />
      <path d="m3 12 9 4.5 9-4.5M3 16l9 4.5 9-4.5" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
    </>
  ),
  map: (
    <>
      <path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20V6.5Z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5C10.2 5 7.8 4.5 4.5 5v13.5C7.8 18 10.2 18.5 12 20c1.8-1.5 4.2-2 7.5-1.5V5c-3.3-.5-5.7 0-7.5 1.5Z" />
      <path d="M12 6.5V20M7.5 8.8h1.8M14.7 8.8h1.8M7.5 12.2h1.8M14.7 12.2h1.8" />
    </>
  ),
  flask: (
    <>
      <path d="M9.5 3.5h5M10 3.5V9l-5 9.5A1.8 1.8 0 0 0 6.6 21h10.8a1.8 1.8 0 0 0 1.6-2.5L14 9V3.5" />
      <path d="M8 15h8" />
    </>
  ),
  chat: (
    <>
      <path d="M5 5h14a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-7l-4.5 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
      <circle cx="8.5" cy="10.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="10.8" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10.8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  sparkles: (
    <>
      <path d="M10.5 3.5c.6 3 2.2 4.6 5.3 5.3-3.1.7-4.7 2.3-5.3 5.3-.6-3-2.2-4.6-5.3-5.3 3.1-.7 4.7-2.3 5.3-5.3Z" />
      <path d="M18 14.5c.3 1.5 1.1 2.3 2.5 2.5-1.4.3-2.2 1.1-2.5 2.5-.3-1.4-1.1-2.2-2.5-2.5 1.4-.2 2.2-1 2.5-2.5Z" />
      <path d="M4.8 16.5v3M3.3 18h3" />
    </>
  ),
  spark: (
    <path d="M12 3.5c.9 4 2.8 5.9 6.8 6.8-4 .9-5.9 2.8-6.8 6.8-.9-4-2.8-5.9-6.8-6.8 4-.9 5.9-2.8 6.8-6.8Z" />
  ),
  check: <path d="m5 12.5 4.3 4.3L19 6.8" />,
  'check-circle': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8 12.2 2.8 2.8 5.4-5.6" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  'x-circle': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.8 21 19.2H3L12 3.8Z" />
      <path d="M12 9v4" />
      <circle cx="12" cy="16.2" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  star: (
    <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.5Z" />
  ),
  'star-filled': (
    <path
      d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.5Z"
      fill="currentColor"
      stroke="none"
    />
  ),
  flame: (
    <path d="M12 21c3.3 0 5.6-2.2 5.6-5.2 0-2.5-1.5-4-3-5.8-.4 1.3-1 2.2-2 2.9C12.8 9 11.2 6.4 9.4 4c.2 3.5-3 6-3 10.8C6.4 18.8 8.7 21 12 21Z" />
  ),
  trophy: (
    <>
      <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Z" />
      <path d="M8 6H5v1.5A2.5 2.5 0 0 0 7.5 10H8M16 6h3v1.5A2.5 2.5 0 0 1 16.5 10H16" />
      <path d="M12 12.5V17M8.5 20h7M10 17h4" />
    </>
  ),
  terminal: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <path d="m7.5 9.5 3 2.5-3 2.5M12.5 15h4" />
    </>
  ),
  checkbox: <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" />,
  'checkbox-checked': (
    <>
      <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" />
      <path d="m8 12.3 2.6 2.6 5.6-5.5" />
    </>
  ),
  blocks: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.8" />
      <rect x="13" y="4" width="7" height="7" rx="1.8" />
      <rect x="4" y="13" width="7" height="7" rx="1.8" />
      <rect x="13" y="13" width="7" height="7" rx="1.8" />
    </>
  ),
  cpu: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="3" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
      <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
    </>
  ),
  gauge: (
    <>
      <path d="M4.5 16.5a8 8 0 1 1 15 0" />
      <path d="m12 14 3.8-4.8" />
      <circle cx="12" cy="14" r="1.5" fill="currentColor" stroke="none" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.8" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  zap: <path d="M13.5 2.8 5.5 13h5.2l-1 8.2L18 10.5h-5.3l.8-7.7Z" />,
  home: (
    <>
      <path d="M3.5 11.2 12 4l8.5 7.2" />
      <path d="M5.5 9.8V20h4.6v-5.2h3.8V20h4.6V9.8" />
    </>
  ),
  dashboard: (
    <>
      <rect x="4" y="4" width="6.5" height="8" rx="2" />
      <rect x="13.5" y="4" width="6.5" height="5" rx="2" />
      <rect x="4" y="15" width="6.5" height="5" rx="2" />
      <rect x="13.5" y="12" width="6.5" height="8" rx="2" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h7M15 7h5M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="13" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
    </>
  ),
  moon: <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  'arrow-up': <path d="M12 19V5M6 11l6-6 6 6" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4.2 4.2" />
    </>
  ),
  play: <path d="M8 5.5v13l10-6.5-10-6.5Z" />,
  upload: (
    <>
      <path d="M12 15V4M8 8l4-4 4 4" />
      <path d="M4.5 15v3.2A1.8 1.8 0 0 0 6.3 20h11.4a1.8 1.8 0 0 0 1.8-1.8V15" />
    </>
  ),
} satisfies Record<string, ReactNode>

type IconName = keyof typeof GLYPHS

const LEGACY_ICON_MAP: Record<string, IconName> = {
  '\u{1F9E0}': 'core',
  '\u{1F680}': 'sprout',
  '\u{1F916}': 'bot',
  '\u{1F9E9}': 'network',
  '\u{1F6E0}': 'database',
  '\u{1F4CB}': 'project',
  '\u{1F3DB}': 'layers',
  '\u{1F9F1}': 'blocks',
  '\u{1F3D7}': 'cpu',
  '\u{1F3AF}': 'target',
  '\u{26A1}': 'zap',
  '\u{1F525}': 'flame',
  '\u{1F4DA}': 'book',
  '\u{1F4D6}': 'book',
  '\u{1F578}': 'network',
  '\u{1F9ED}': 'compass',
  '\u{1F5FA}': 'map',
  '\u{1F9EA}': 'flask',
}

function resolveIconName(value: string | null | undefined): IconName {
  if (value && value in GLYPHS) return value as IconName
  const clean = value?.replace(/\uFE0F/g, '')
  if (clean && clean in LEGACY_ICON_MAP) return LEGACY_ICON_MAP[clean]
  return 'spark'
}

export function Icon({
  name,
  size = 20,
  className = '',
  strokeWidth = 1.8,
  title,
}: {
  name: string
  size?: number
  className?: string
  strokeWidth?: number
  title?: string
}) {
  const iconName = resolveIconName(name)
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 align-[-0.15em] ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
    >
      {title && <title>{title}</title>}
      {GLYPHS[iconName]}
    </svg>
  )
}
