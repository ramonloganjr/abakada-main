import { useI18n } from '../contexts/I18nContext'
import { projectActivity } from '../lib/catalog'

const LABELS = { active: 'Active', stable: 'Stable', stale: 'Stale', archived: 'Archived' }

/**
 * Says how recently a tool's code changed. Shows nothing for a tool whose
 * repository nobody has read lately.
 * @param {{ tool: import('../types').Tool, inModal?: boolean }} props
 */
export default function ActivityBadge({ tool, inModal = false }) {
  const { t } = useI18n()
  const status = projectActivity(tool)
  if (!status) return null
  const facts = `${t('health.lastUpdated', 'Last updated')}: ${tool.last_update}`
  return (
    <span
      className={inModal ? `badge badge--health badge--health-${status}` : `health-badge health-badge--${status}`}
      title={facts}
    >
      <span className={inModal ? 'health-indicator__dot' : 'health-badge__dot'} />
      <span className="health-badge__label">{t(`health.${status}`, LABELS[status])}</span>
    </span>
  )
}
