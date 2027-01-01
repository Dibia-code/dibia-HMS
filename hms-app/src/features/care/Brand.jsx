import navy from './dibia-navy.svg'
import white from './dibia-white.svg'

export function Brand({ inverse = false }) {
  return (
    <strong style={{ display: 'inline-flex' }}>
      <img src={inverse ? white : navy} width="98" height="29" alt="Dibia" />
    </strong>
  )
}
