import { notFound } from 'next/navigation'
import { TEAM_ENABLED } from '../../../modules/project/fields'

export const metadata = { title: 'Project invite', robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default function InviteLayout({ children }) {
  if (!TEAM_ENABLED) notFound()
  return children
}
