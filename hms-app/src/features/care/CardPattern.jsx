import { useId } from 'react'

// Original studies inspired by Nigerian textile traditions. No profile data is used.
const patterns = {
  adire: (
    <g stroke="#bde6ff" strokeWidth="1.6" fill="none">
      <path d="M1 1H59V59H1Z M5 5H55V55H5Z M30 5V55 M5 30H55" strokeDasharray="3 2" />
      {[0, 90, 180, 270].map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle} 30 30)`}
          d="M30 30 Q4 30 10 10 Q30 5 30 30 L15 15"
        />
      ))}
      <circle cx="30" cy="30" r="5" fill="#bde6ff" />
    </g>
  ),
  akwete: (
    <g fill="#f2b65e">
      <path d="M0 0H60V4H0ZM0 56H60V60H0ZM0 8H60V10H0ZM0 50H60V52H0Z" />
      <path d="M0 30h6v-6h6v-6h9v-5h18v5h9v6h6v6h6l-6 6h-6v6h-9v5H21v-5h-9v-6H6Z" />
      <path d="M10 30L30 16L50 30L30 44Z" fill="#8b3128" />
      <path d="M20 30L30 22L40 30L30 38Z" fill="#ffebac" />
    </g>
  ),
  stitch: (
    <g stroke="#a8e6cf" fill="none" strokeWidth="2.2">
      <path d="M30 2L58 30L30 58L2 30ZM10 10H50V50H10ZM30 14L46 30L30 46L14 30Z" />
      <path d="M0 0L60 60M0 60L60 0" strokeDasharray="2 3" />
      <circle cx="30" cy="30" r="6" stroke="#fdce75" />
    </g>
  ),
  tiv: (
    <g fill="#f8f4e8">
      <path d="M0 0H15V60H0ZM20 0H22V60H20ZM27 0H42V60H27ZM46 0H49V60H46Z" />
      <path d="M0 0V60" stroke="#747473" strokeWidth="120" strokeDasharray="0.4 2" />
    </g>
  ),
}
const keys = ['classic', 'adire', 'akwete', 'stitch', 'tiv']
export function CardPattern({ design }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="weave" aria-hidden="true" width="100%" height="100%">
      <defs>
        <pattern
          id={id}
          width="60"
          height="60"
          patternUnits="userSpaceOnUse"
          patternTransform={design === 4 ? 'rotate(32)' : 'rotate(-12)'}
        >
          {patterns[keys[design]]}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}
