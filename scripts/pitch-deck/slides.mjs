// The text of the pitch deck. Numbers come from facts.mjs, never typed in here.
//
// Say only what the site can show. In particular: nobody has recorded a review of
// the tools yet, the record of practice is self-reported, and Google Analytics
// counts visits. tests/unit/pitch-deck.test.mjs checks the wording.
import { PRESS } from '../../src/lib/press.js'

const n = (value) => value.toLocaleString('en-US')
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

const columns = (items) => `<div class="cols cols--3">${items.map(([title, text]) => `
  <div class="col"><h3>${title}</h3><p class="text">${text}</p></div>`).join('')}</div>`
const stats = (items, template) => `<div class="stats" style="grid-template-columns: ${template}">${items.map(([value, label]) => `
  <div class="stat"><b>${value}</b><span>${label}</span></div>`).join('')}</div>`

/**
 * @param {ReturnType<import('./facts.mjs').gatherFacts>} f
 * @returns {Array<{ theme: 'light' | 'dark', raised?: boolean, cover?: boolean, section?: string, html: string }>}
 */
export function slides(f) {
  return [
    {
      theme: 'dark', cover: true,
      html: `
      <div class="cover">
        <div>
          <p class="cover__date">Impact and partnership pitch, ${f.asOf.slice(0, 4)}</p>
          <h1>Open tools.<br>Real learning.<br>Built for Filipinos.</h1>
          <p class="lead">A free learning platform with ${n(f.tools)} software tools and ${f.paths} step-by-step learning paths for Filipino students, educators, and professionals.</p>
          <div class="chips"><span class="chip">Independent</span><span class="chip">Open source</span><span class="chip">No account needed</span><span class="chip">Offline-ready</span></div>
        </div>
        <figure class="frame"><img src="/deck-shots/home.png" alt="The Abakada home page"><figcaption>The home page at abakada.org</figcaption></figure>
      </div>
      <p class="cover__foot">abakada.org &nbsp;·&nbsp; partnerships@abakada.org</p>`,
    },
    {
      theme: 'light', section: 'Mission',
      html: `
      <div class="mission">
        <div>
          <h2>Make powerful free tools<br><span class="accent">easy to find and easy to use</span><br>for every Filipino learner.</h2>
          <p class="lead">Much of the software people need already exists and costs nothing. Abakada helps them discover it, understand it, and start using it.</p>
        </div>
        <img src="/deck-shots/flag.png" alt="Flag of the Philippines">
      </div>
      <div class="body">${columns([
        ['Open', 'Code under MIT and content under CC BY 4.0. Anyone may reuse it with credit.'],
        ['Local', 'Made around Filipino learner roles, four languages, and slow or missing connections.'],
        ['Practical', 'Every path ends in action: choose a tool, finish a task, build a habit.'],
      ])}</div>`,
    },
    {
      theme: 'light', raised: true, section: 'The access gap',
      html: `
      <h2>The software gap is now a navigation gap.</h2>
      <p class="lead">Capable free tools already exist. What is missing is a local path from hearing about one to using it well.</p>
      <div class="body">
        ${columns([
          ['Paid defaults', 'Familiar software often assumes a subscription, a credit card, or a license for the whole school.'],
          ['Scattered alternatives', 'Open tools live across code repositories, English-only sites, and uneven documentation.'],
          ['A confidence gap', 'Learners who find an option still need to know: is it really free, is it still maintained, and where do I begin?'],
        ])}
        <p class="note" style="margin-top: 52px">Our approach: solve the journey, not the supply.</p>
      </div>`,
    },
    {
      theme: 'dark', section: 'The product',
      html: `
      <h2>A front door to free software.</h2>
      <div class="body shot-and-points" style="margin-top: 28px">
        <figure class="frame"><img src="/deck-shots/tool.png" alt="The Abakada page for LibreOffice"></figure>
        <div class="points">
          <div class="col"><h3>Search that narrows quickly</h3><p class="text">Platform, tags, and ${f.categories} categories cut ${n(f.tools)} tools down to a short list.</p></div>
          <div class="col"><h3>A start for beginners</h3><p class="text">Pick a role, or look up the free option for a paid program you already know.</p></div>
          <div class="col"><h3>Facts beside the choice</h3><p class="text">Each tool page shows the license, the cost where we have checked it, and a link to the official site.</p></div>
        </div>
      </div>`,
    },
    {
      theme: 'dark', raised: true, section: 'Learner journey',
      html: `
      <h2>Five steps from curious to capable.</h2>
      <p class="lead">Each step removes one thing that stops people from starting.</p>
      <div class="body">
        <div class="steps">${[
          ['Choose a role', 'Student, educator, researcher, designer, developer, and more.'],
          ['Find a path', 'Each path links a goal to a short list of tools.'],
          ['Practice', 'Stages pair clear objectives with hands-on tasks.'],
          ['Go offline', 'Save a whole path and keep learning without a signal.'],
          ['See progress', 'Streaks, badges, and a self-reported record of practice.'],
        ].map(([title, text], i) => `<div class="step"><div class="step__n">${i + 1}</div><h3>${title}</h3><p class="text">${text}</p></div>`).join('')}</div>
        <p class="note" style="margin-top: 54px">No account is needed. Progress and bookmarks stay on the learner's device.</p>
      </div>`,
    },
    {
      theme: 'light', section: 'Product logic',
      html: `
      <h2>The catalog is the foundation. Learning is the product.</h2>
      <p class="lead">Each layer adds structure on top of the same open data.</p>
      <div class="body"><div class="layers">${[
        [`${n(f.tools)} tools`, `A searchable base. ${n(f.access['open-source'])} of them are open source.`],
        [`${f.categories} categories`, 'Tools grouped by the job they do and labeled by license.'],
        [`${f.paths} learning paths`, `${f.stages} stages with objectives, hands-on tasks, and curriculum tags.`],
        ['Local progress', 'Bookmarks, offline paths, streaks, and badges.'],
      ].map(([title, text]) => `<div class="layer"><strong>${title}</strong><span>${text}</span></div>`).join('')}</div></div>`,
    },
    {
      theme: 'dark', section: 'Guided learning',
      html: `
      <h2>The path starts with the learner.</h2>
      <p class="lead">People pick from ${f.roles} roles and get a starting place before they face the full catalog.</p>
      <div class="body guided">
        <div>
          ${stats([[f.roles, 'learner roles'], [f.tracks, 'skill tracks'], [f.paths, 'learning paths'], [f.stages, 'hands-on stages']], '1fr 1fr')}
          <p class="text" style="margin-top: 30px">Together the paths teach ${f.pathTools} different tools, from safe browsing and research to coding, design, and accounting.</p>
        </div>
        <figure class="frame"><img src="/deck-shots/roles.png" alt="The role picker: What best describes you?"></figure>
      </div>`,
    },
    {
      theme: 'light', raised: true, section: 'Built for real conditions',
      html: `
      <h2>Designed for the archipelago, not an ideal connection.</h2>
      <div class="body"><div class="rows">${[
        [`${f.languages} languages`, 'Menus and main pages in English, Tagalog, Ilokano, and Bisaya. Tool descriptions and lessons are in English for now.'],
        ['Offline paths', 'The learner sees the download size first. A path is marked ready only when every page it needs is saved.'],
        ['Read aloud', 'Lessons go one step at a time, and the device can read each step out loud.'],
        ['Lite mode', 'Skips heavy visuals and motion when the browser reports a slow or data-saving connection.'],
              ['Installs like an app', 'It can sit on a phone or laptop home screen, and it asks for no sign-up.'],
      ].map(([title, text]) => `<div class="row row--inclusive"><h3>${title}</h3><p class="text">${text}</p></div>`).join('')}</div></div>`,
    },
    {
      theme: 'dark', raised: true, section: 'Trust',
      html: `
      <h2>Trust is earned in details people can check.</h2>
      <div class="body trust">
        <div class="trust__points">
          <div class="col"><h3>Labels that match the record</h3><p class="text">A tool is called open source or free only when its license or official site says so. If we have not checked the price, the page says that.</p></div>
          <div class="col"><h3>Links to the source</h3><p class="text">Every tool links to its official site. For ${n(f.withSource)} we also read the public code to see how recently it changed.</p></div>
          <div class="col"><h3>Little to collect</h3><p class="text">No account and no learner profile. Google Analytics counts visits and sets no cookies unless the visitor accepts.</p></div>
        </div>
        <table>
          <caption>How the ${n(f.tools)} tools are labeled</caption>
          ${[
            ['Open source', f.access['open-source']], ['Partly paid', f.access['partly-paid']],
            ['Source available', f.access['source-available']], ['Not open source, price not checked', f.access.unchecked],
            ['Paid', f.access.paid], ['Free, closed source', f.access.free], ['Total', f.tools],
          ].map(([label, value]) => `<tr><th scope="row">${label}</th><td>${n(value)}</td></tr>`).join('')}
        </table>
      </div>`,
    },
    {
      theme: 'light', section: 'Proof',
      html: `
      <h2>The product is live, and the numbers are public.</h2>
      <p class="lead">The visitor count comes from Google Analytics and is shown on the site. The catalog is open for anyone to inspect.</p>
      <div class="body">
        ${stats([
          [n(f.visitors), `visitors as of ${day(f.visitorsAsOf)}`], [n(f.tools), 'tools listed'],
          [f.categories, 'categories'], [f.paths, 'learning paths'], [f.languages, 'languages'],
        ], '1.5fr 1.1fr 1fr 1fr 0.8fr')}
        <h3 style="margin-top: 56px">Featured by ${f.press} media outlets</h3>
        <div class="press">${PRESS.map((p) => `<img src="${p.logoLight}" alt="${p.name}">`).join('')}</div>
      </div>`,
    },
    {
      theme: 'dark', section: 'How it scales',
      html: `
      <h2>Boringly reliable is a growth strategy.</h2>
      <p class="lead">The site is a set of ready-made files, which keeps it fast, easy to audit, and cheap to run as more people use it.</p>
      <div class="body">
        <div class="flow">${[
          ['Open data', 'The catalog is a file with a public change history.'],
          ['Pages built ahead', 'Every tool and path gets its own ready-made page.'],
          ['Global delivery', 'Files are served from a content network, close to the reader.'],
          ['Saved on device', 'The app keeps the paths a learner downloads.'],
        ].map(([title, text]) => `<div class="flow__step"><h3>${title}</h3><p class="text">${text}</p></div>`).join('')}</div>
        ${columns([
          ['No server to maintain', 'Fewer parts that can fail, and less upkeep.'],
          ['No user database', 'There are no learner accounts to protect or lose.'],
          ['Ready for busy days', 'A traffic spike means more files served, not more servers.'],
        ])}
      </div>`,
    },
    {
      theme: 'light', raised: true, section: 'Ways to partner',
      html: `
      <h2>Three honest ways to help.</h2>
      <p class="lead">Pick the one that fits how you want to contribute.</p>
      <div class="body"><div class="partner">${[
        ['Community Supporter', 'For NGOs, schools, and student groups', ['Logo and link on the partners page', 'Cross-promotion on social channels', 'Joint outreach to Filipino learners', 'Annual impact recap']],
        ['Content &amp; Editorial Partner', 'For educators, publishers, and open-source projects', ['Co-authored paths or tool collections', 'Bylined guides under CC BY 4.0', 'Featured tool spotlights', 'Translation contributions']],
        ['Infrastructure Sponsor', 'For companies offering hosting, tools, or funding', ['Recognition on the site and in our deck', 'A place in the project README', 'Direct contact with the maintainer', 'Public, transparent attribution']],
      ].map(([title, who, gets]) => `<div class="partner__card"><h3>${title}</h3><p class="partner__for">${who}</p><ul>${gets.map((g) => `<li>${g}</li>`).join('')}</ul></div>`).join('')}</div></div>`,
    },
    {
      theme: 'dark', raised: true, section: 'What support unlocks',
      html: `
      <h2>Support goes straight into work learners feel.</h2>
      <p class="lead">The next chapter is editorial work and reach. The technology is already in place.</p>
      <div class="body"><div class="rows">${[
        ['Reviewed tools', `Record a dated human review for every tool, starting with the ${f.pathTools} used in learning paths.`],
        ['Deeper translation', 'Bring lessons and tool descriptions into Tagalog, Ilokano, and Bisaya, checked by native speakers.'],
        ['Classroom material', 'Printable guides, tool collections, and offline bundles for schools with limited internet.'],
        ['New audiences', 'Paths for civic volunteers, returning OFWs, and out-of-school youth, written with people who know them.'],
      ].map(([title, text], i) => `<div class="row row--support"><span class="row__n">${i + 1}</span><h3>${title}</h3><p class="text">${text}</p></div>`).join('')}</div></div>`,
    },
    {
      theme: 'dark', cover: true, section: 'Contact',
      html: `
      <div class="contact">
        <h2>If this mission resonates, start with one concrete deliverable.</h2>
        <p class="lead">Sponsor a translation sprint. Co-author a learning path. Put offline paths in the hands of teachers. We will shape the work around real learners and build it in public.</p>
        <div class="buttons"><a class="button" href="mailto:partnerships@abakada.org">partnerships@abakada.org</a><a class="button button--ghost" href="https://abakada.org">abakada.org</a></div>
      </div>
      <p class="cover__foot">Independent, founder-led, open source, and free to learners. Figures as of ${day(f.asOf)}.</p>`,
    },
  ]
}

/** The whole deck as one HTML page, one 1280 x 720 slide per printed page. */
export function deckHtml(facts, css) {
  const all = slides(facts)
  const page = (i) => String(i + 1).padStart(2, '0')
  return `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8">
<title>Abakada Impact Pitch Deck ${facts.asOf.slice(0, 4)}</title>
<style>${css}</style></head><body>${all.map((s, i) => {
    const logo = `<img class="slide__logo" src="/assets/logo/logo-${s.theme}-background.svg" alt="Abakada.org">`
    const kind = `slide${s.raised ? ' slide--raised' : ''}${s.cover ? ' slide--cover' : ''}`
    return `<section class="${kind}" data-theme="${s.theme}">${s.cover ? logo : `<div class="slide__head">${logo}<span class="slide__section">${s.section}</span></div>`}
${s.html}
${s.cover ? '' : `<div class="slide__foot"><span>abakada.org</span><span>${page(i)} / ${page(all.length - 1)}</span></div>`}</section>`
  }).join('\n')}</body></html>`
}
