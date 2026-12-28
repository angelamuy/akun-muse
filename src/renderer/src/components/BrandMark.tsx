import logoUrl from '../assets/logo.png'

interface BrandMarkProps {
  size?: number
  className?: string
}

/** Logo aplikasi Akun Muse. */
export function BrandMark({ size = 28, className = '' }: BrandMarkProps): React.JSX.Element {
  return (
    <img
      src={logoUrl}
      alt="Akun Muse"
      width={size}
      height={size}
      draggable={false}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
      style={{
        width: size,
        height: size,
        filter: 'drop-shadow(0 4px 10px rgb(0 0 0 / 0.18))'
      }}
    />
  )
}
