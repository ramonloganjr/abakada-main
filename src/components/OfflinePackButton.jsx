import { useState, useEffect, useCallback } from 'react'
import { useI18n } from '../contexts/I18nContext'
import { useLowBandwidth } from '../hooks/useLowBandwidth'
import Icon from './Icon'
import {
  offlineSupported,
  loadOfflineManifest,
  computePackUrls,
  estimatePackSize,
  savedPackUrls,
  packStatus,
  formatBytes,
  downloadPack,
  removePack,
} from '../lib/offlinePacks'
import { getPacks, onChange } from '../lib/progressStore'
import { fillTemplate } from '../lib/template'

/**
 * "Download this path for offline learning" control. Saves everything the
 * pathway needs so the learner can study with no connection. It shows the cost
 * up front (it matters on 2G), real progress while downloading, and says
 * "Available offline" only after finding every file in the cache.
 */
export default function OfflinePackButton({ toolkit }) {
  const { t, lang } = useI18n()
  const { isLowBandwidth, saveData } = useLowBandwidth()
  const [status, setStatus] = useState('checking') // checking | none | incomplete | ready
  const [size, setSize] = useState(null) // { download, storage }
  const [progress, setProgress] = useState(null) // { done, total } while downloading
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  // Look again whenever the registry changes (e.g. removed from the dashboard).
  useEffect(() => {
    if (!offlineSupported()) return
    let current = true
    const check = async () => {
      const next = await packStatus(toolkit.id, lang).catch(() => 'none')
      if (!current) return
      setStatus(next)
      if (next === 'ready') return
      try {
        const [manifest, saved] = await Promise.all([loadOfflineManifest(), savedPackUrls()])
        if (current) setSize(estimatePackSize(computePackUrls(toolkit, lang, manifest), manifest, saved))
      } catch {
        if (current) setSize(null) // offline, or no build manifest (dev server)
      }
    }
    check()
    const stop = onChange(check)
    return () => { current = false; stop() }
  }, [toolkit, lang])

  const handleDownload = useCallback(async () => {
    if (busy) return
    setBusy(true)
    setError(false)
    setProgress({ done: 0, total: 1 })
    try {
      const res = await downloadPack(toolkit, {
        lang,
        onProgress: (done, total) => setProgress({ done, total }),
      })
      if (!res.ok) setError(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }, [busy, toolkit, lang])

  const handleRemove = useCallback(async () => {
    setBusy(true)
    setError(false)
    try { await removePack(toolkit.id) } finally { setBusy(false) }
  }, [toolkit])

  if (!offlineSupported() || (status === 'checking' && !busy)) return null

  // Downloading state.
  if (busy && progress) {
    const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
    const label = t('learningPaths.downloading', 'Downloading…')
    return (
      <div className="offline-pack offline-pack--busy" aria-live="polite">
        <div className="offline-pack__progress" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="offline-pack__progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="offline-pack__busy-label">
          <Icon name="download" collection="ui" size={14} />
          {label} {pct}%
        </span>
      </div>
    )
  }

  // Downloaded, and every file is there.
  if (status === 'ready') {
    return (
      <div className="offline-pack offline-pack--ready">
        <span className="offline-pack__status">
          <Icon name="check-circle" collection="ui" size={16} />
          <span>
            <strong>{t('learningPaths.availableOffline', 'Available offline')}</strong>
            <span className="offline-pack__meta"> · {formatBytes(getPacks()[toolkit.id]?.bytes || 0)}</span>
          </span>
        </span>
        <button type="button" className="offline-pack__remove" onClick={handleRemove}>
          {t('learningPaths.removeDownload', 'Remove')}
        </button>
      </div>
    )
  }

  // Not downloaded, or some files are missing.
  const incomplete = status === 'incomplete'
  return (
    <div className="offline-pack">
      {incomplete && !error && (
        <p className="offline-pack__error" role="status">
          {t('learningPaths.offlineIncomplete', 'This download is not complete, so the path will not fully open offline yet.')}
        </p>
      )}
      <button type="button" className="offline-pack__btn btn btn--secondary btn--sm" onClick={handleDownload} disabled={busy}>
        <Icon name="download" collection="ui" size={14} />
        {incomplete
          ? t('learningPaths.finishDownload', 'Finish download')
          : t('learningPaths.downloadForOffline', 'Download for offline')}
        {size && <span className="offline-pack__size">~{formatBytes(size.download)}</span>}
      </button>
      {size && (
        <p className="offline-pack__hint">
          {fillTemplate(
            t('learningPaths.offlineSize', 'Uses about {download} of data and {storage} of space on this device.'),
            { download: formatBytes(size.download), storage: formatBytes(size.storage) },
          )}
        </p>
      )}
      {(isLowBandwidth || saveData) && (
        <p className="offline-pack__hint">
          <Icon name="info" collection="ui" size={12} />
          {t('learningPaths.offlineHintSlow', 'On a slow connection? Download once on Wi-Fi, then learn anywhere.')}
        </p>
      )}
      {error && (
        <p className="offline-pack__error" role="alert">
          {t('learningPaths.downloadError', 'Some files could not be saved. Check your connection and try again.')}
        </p>
      )}
      {incomplete && (
        <button type="button" className="offline-pack__remove" onClick={handleRemove} disabled={busy}>
          {t('learningPaths.removeDownload', 'Remove')}
        </button>
      )}
    </div>
  )
}
