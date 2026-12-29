import {
  Bolt,
  Briefcase,
  Film,
  Globe,
  Palette,
  Sparkles,
  Star,
  User,
  Video
} from 'lucide-react'
import { deriveInitials, type ProfileIconName } from '../../../shared/constants'

const ICON_MAP: Record<Exclude<ProfileIconName, 'initials'>, typeof Video> = {
  sparkles: Sparkles,
  film: Film,
  video: Video,
  star: Star,
  bolt: Bolt,
  palette: Palette,
  globe: Globe,
  briefcase: Briefcase,
  user: User
}

export function ProfileAvatar({
  alias,
  color,
  icon,
  size = 32,
  className = ''
}: {
  alias: string
  color: string
  icon: ProfileIconName
  size?: number
  className?: string
}): React.JSX.Element {
  const Icon = icon !== 'initials' ? ICON_MAP[icon] : null
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none ${className}`}
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: Math.max(10, Math.round(size * 0.36))
      }}
      aria-hidden="true"
    >
      {Icon ? <Icon size={Math.round(size * 0.52)} strokeWidth={2.2} /> : deriveInitials(alias)}
    </span>
  )
}
