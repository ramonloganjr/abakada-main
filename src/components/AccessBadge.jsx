import { useI18n } from '../contexts/I18nContext'
import { ACCESS_LABELS, toolAccess } from '../lib/catalog'

/** Says whether a tool is open source, free, partly paid or paid. */
export default function AccessBadge({ tool, className = '' }) {
  const { t } = useI18n()
  const access = toolAccess(tool)
  const { key, label } = ACCESS_LABELS[access]
  const isFoss = access === 'open-source'
  return (
    <span className={`${className} ${isFoss ? 'badge--foss' : 'badge--proprietary'}`}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        {isFoss
          ? <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></>
          : <><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>}
      </svg>
      {t(key, label)}
    </span>
  )
}
