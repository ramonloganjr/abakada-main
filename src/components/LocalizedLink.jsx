import { Link } from 'react-router-dom'
import { useI18n } from '../contexts/I18nContext'
import { localizePath } from '../lib/canonical'

/**
 * Drop-in replacement for react-router's <Link> that keeps the reader's
 * language. Use this for every in-app link: a plain <Link to="/about"> sends a
 * Tagalog reader to the English address. tests/unit/routing.test.mjs fails the
 * build if a file imports the router's Link directly.
 */
export default function LocalizedLink({ to, ...props }) {
  const { lang } = useI18n()
  return <Link to={localizePath(to, lang)} {...props} />
}
