import { useState } from 'react'
import { useI18n } from '../contexts/I18nContext'
import { fillTemplate } from '../lib/template'
import Icon from './Icon'

/**
 * Printable "Record of Practice". Not a certificate: the learner ticks the tasks
 * off, and nothing checks the work.
 */
export default function CompletionCertificate({ toolkit }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')

  // The date it was printed. When each task was done is not recorded, so the
  // record must not present today as the completion date.
  const printedDate = new Date().toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <>
      <div className="cert-trigger">
        <span className="cert-trigger__icon" aria-hidden="true">
          <Icon name="award" collection="ui" size={20} />
        </span>
        <div className="cert-trigger__copy">
          <strong>{t('learningPaths.certPathwayMastered', 'Path finished!')}</strong>
          <p>{t('learningPaths.certGetDesc', 'You checked off every stage. Get your record of practice.')}</p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => setOpen(true)}
        >
          {t('learningPaths.certGetButton', 'Get Record')}
          <Icon name="external-link" collection="ui" size={12} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div
          className="cert-modal"
          role="dialog"
          aria-modal="true"
          aria-label={t('learningPaths.certAriaLabel', 'Record of Practice')}
          onClick={e => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="cert-modal__inner">
            <div className="cert-modal__controls no-print">
              <div className="cert-modal__name-row">
                <label htmlFor="cert-name" className="cert-modal__label">
                  {t('learningPaths.certNameLabel', 'Your name')}{' '}
                  <span className="cert-modal__optional">{t('learningPaths.certNameOptional', '(optional)')}</span>
                </label>
                <input
                  id="cert-name"
                  type="text"
                  className="cert-modal__input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder={t('learningPaths.certNamePlaceholder', 'Enter your name')}
                  maxLength={80}
                  autoFocus
                />
              </div>
              <div className="cert-modal__btns">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => window.print()}
                >
                  <Icon name="printer" collection="ui" size={14} aria-hidden="true" />
                  {t('learningPaths.certPrintButton', 'Print / Save as PDF')}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setOpen(false)}
                >
                  {t('learningPaths.certClose', 'Close')}
                </button>
              </div>
            </div>

            <div className="certificate" aria-label={t('learningPaths.certAriaLabel', 'Record of Practice')}>
              <div className="certificate__outer">
                <div className="certificate__inner">
                  <div className="certificate__logo">Abakada</div>
                  <div className="certificate__heading">{t('learningPaths.certTitle', 'Record of Practice')}</div>
                  <p className="certificate__presented-to">{t('learningPaths.certThisCertifies', 'This records that')}</p>
                  <div className="certificate__name">
                    {name.trim() || '\u00A0'}
                  </div>
                  <p className="certificate__completed-text">{t('learningPaths.certHasCompleted', 'checked off every task in')}</p>
                  <div className="certificate__path-title">{toolkit.title}</div>
                  {toolkit.tagline && (
                    <div className="certificate__path-tagline">{toolkit.tagline}</div>
                  )}
                  <div className="certificate__meta">
                    <div className="certificate__date">{fillTemplate(t('learningPaths.certPrintedOn', 'Printed on {date}'), { date: printedDate })}</div>
                    {toolkit.duration && (
                      <div className="certificate__duration">{toolkit.duration}</div>
                    )}
                  </div>
                  <p className="certificate__self-reported">
                    {t('learningPaths.certSelfReported', 'Self-reported by the learner. Abakada has not tested this work.')}
                  </p>
                  <div className="certificate__seal" aria-hidden="true">
                    <Icon name="award" collection="ui" size={36} />
                  </div>
                  <div className="certificate__footer-line">
                    {t('learningPaths.certFooter', 'abakada.org · Free & Open-Source Tools for Filipinos')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
