import { useLocation } from 'react-router-dom'
import { useI18n } from '../contexts/I18nContext'
import { isTranslated } from '../lib/canonical'
import Icon from './Icon'

/**
 * Tells readers, in their own language, that the page they opened has
 * English-only content, and offers the full English version. Renders nothing in
 * English or on translated pages.
 */
export default function EnglishOnlyNotice() {
  const { pathname } = useLocation()
  const { t, lang, setLanguage } = useI18n()
  if (lang === 'en' || isTranslated(pathname)) return null

  return (
    <div className="language-notice" role="note">
      <div className="container language-notice__inner">
        <Icon name="globe" collection="ui" size={16} />
        <p className="language-notice__text">
          {t('common.englishOnly', "This page's content is only in English for now. Menus and buttons are in your language.")}
        </p>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setLanguage('en')}>
          {t('common.viewInEnglish', 'View in English')}
        </button>
      </div>
    </div>
  )
}
