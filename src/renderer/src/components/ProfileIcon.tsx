import {
  Briefcase,
  Camera,
  Clapperboard,
  Film,
  Layers,
  Sparkles,
  Tv,
  Video,
  Wand2
} from 'lucide-react'
import { deriveAvatarText, type ProfileIconName } from '../../../shared/constants'

const ICON_MAP: Record<Exclude<ProfileIconName, 'initials'>, typeof Video> = {
  video: Video,
  film: Film,
  sparkles: Sparkles,
  clapperboard: Clapperboard,
  camera: Camera,
  tv: Tv,
  wand: Wand2,
  layers: Layers,
  briefcase: Briefcase
}

/** AK-06: Avatar berwarna dengan inisial atau ikon khusus per profil. */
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
      {Icon ? <Icon size={Math.round(size * 0.52)} strokeWidth={2.2} /> : deriveAvatarText(alias)}
    </span>
  )
}
