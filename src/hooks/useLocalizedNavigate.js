import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../contexts/I18nContext'
import { localizePath } from '../lib/canonical'

/** useNavigate() that keeps the reader's language. See LocalizedLink. */
export function useLocalizedNavigate() {
  const navigate = useNavigate()
  const { lang } = useI18n()
  return useCallback((to, options) => navigate(localizePath(to, lang), options), [navigate, lang])
}
