import Link from '../components/LocalizedLink'
import { useI18n } from '../contexts/I18nContext'
import StaticPageLayout from '../components/StaticPageLayout'
import SEO from '../components/SEO'
import { pageMeta } from '../lib/pageMeta'

export default function Privacy() {
  const { t, lang } = useI18n()
  return (
    <>
    <SEO {...pageMeta.privacy} lang={lang} />
    <StaticPageLayout
      breadcrumb={t('breadcrumb.privacy', 'Privacy Policy')}
      heroTitle={t('pages.privacy.heroTitle', 'Privacy Policy')}
      heroSubtitle={`${t('pages.privacy.lastUpdated', 'Last updated')}: December 28, 2026`}
    >
      <section className="content-section">
        <div className="container">
          <article className="legal-content">
            <div className="legal-intro">
              <p>This page explains what <strong>abakada.org</strong> (the "Site") records when you visit, who receives it, and what stays on your device. The Site has no accounts, shows no ads, and does not sell your information.</p>
            </div>
            <section className="legal-section">
              <h2>1. Google Analytics</h2>
              <p>We use <strong>Google Analytics 4</strong>, a service of Google, to count visits and see which pages help people. Its script loads on every page.</p>
              <ul>
                <li><strong>Before you choose, or if you decline:</strong> Google Analytics sets no cookies. Google still receives a basic signal for each page view, such as the page address, the type of browser and device, and the time.</li>
                <li><strong>If you accept:</strong> Google Analytics also sets cookies, so it can tell that two visits came from the same browser.</li>
              </ul>
              <p>We ask Google to anonymize IP addresses, and advertising features are turned off. We also measure how fast pages load. We use the results only as totals, for example the visitor count in the footer. Google explains how it handles this data in its <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">privacy policy</a>.</p>
              <p>Your choice is kept in your browser. To choose again, clear the Site's data in your browser settings and reload the page.</p>
            </section>
            <section className="legal-section">
              <h2>2. What Stays on Your Device</h2>
              <p>Your language, theme, bookmarks, tool comparisons, learning progress, and downloaded learning paths are stored in your browser, not on our servers. We cannot see them. They are not sent to us, and they do not move to your other devices. Clearing the Site's data in your browser deletes them.</p>
            </section>
            <section className="legal-section">
              <h2>3. Other Companies That Receive a Request</h2>
              <ul>
                <li><strong>Vercel</strong> hosts the Site. Like any web host, it receives your IP address and the address of each page you request.</li>
                <li><strong>App Builders PH</strong> (appbuildersph.com) provides the small voting badge in the footer. When the badge loads, that site receives your IP address and browser type, and it may use its own analytics.</li>
              </ul>
              <p>We may also disclose information when the law requires it.</p>
            </section>
            <section className="legal-section">
              <h2>4. When You Write to Us</h2>
              <p>If you email us, we receive your email address and whatever you write. We use them to reply.</p>
            </section>
            <section className="legal-section">
              <h2>5. Third-Party Links</h2>
              <p>Our Site contains links to third-party websites. We are not responsible for the privacy practices or content of these external sites.</p>
            </section>
            <section className="legal-section">
              <h2>6. Data Security</h2>
              <p>The Site is served over an encrypted connection (HTTPS). We keep no database of visitors, so there is no user record of yours for us to lose.</p>
            </section>
            <section className="legal-section">
              <h2>7. Your Rights</h2>
              <p>Depending on your location, you may have certain rights regarding your personal information, including access, correction, deletion, and portability. Contact us at <a href="mailto:hello@abakada.org">hello@abakada.org</a> to exercise these rights.</p>
            </section>
            <section className="legal-section">
              <h2>8. Changes to This Policy</h2>
              <p>We may update this Privacy Policy from time to time. When we do, we post the new version on this page and change the "Last updated" date.</p>
            </section>
            <section className="legal-section">
              <h2>9. Contact Us</h2>
              <p>If you have questions about this Privacy Policy, please contact us at <a href="mailto:hello@abakada.org">hello@abakada.org</a> or visit our <Link to="/contact">contact page</Link>.</p>
            </section>
          </article>
        </div>
      </section>
    </StaticPageLayout>
    </>
  )
}
