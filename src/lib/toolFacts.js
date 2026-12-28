// @ts-check
// Sentences about a tool that are built from its record: what it is, and whether
// it costs anything. The same wording feeds the page, its FAQ markup and search
// engines, so a claim cannot be right in one place and wrong in another.
import { toolAccess } from './catalog.js'

/** @typedef {import('../types').Tool} Tool */

/** "X is a …" @param {Tool} tool @returns {string} the sentence without the name */
export function toolDefinition(tool) {
  const kind = `${tool.category || 'productivity'} tool`
  switch (toolAccess(tool)) {
    case 'open-source':
      return `is a free, open-source ${kind}${tool.license ? ` distributed under ${tool.license}` : ''}.`
    case 'source-available':
      return `is a ${kind} with public source code. Its licence${tool.license ? ` (${tool.license})` : ''} limits some uses, so it is not open source.`
    case 'free':
      return `is a free, closed-source ${kind}.`
    case 'partly-paid':
      return `is a ${kind} with a free version. Some features or uses cost money, and it is not open source.`
    case 'paid':
      return `is a paid, closed-source ${kind}.`
    default:
      return `is a closed-source ${kind}.`
  }
}

/** Answer to "Is X free?" @param {Tool} tool @returns {string} */
export function costAnswer(tool) {
  const { name } = tool
  const checked = tool.costChecked ? ` We checked this on the official site on ${tool.costChecked}.` : ''
  switch (toolAccess(tool)) {
    case 'open-source':
      return `Yes. ${name} is open source${tool.license ? ` (${tool.license})` : ''}, so the software is free to use, copy, and change. A hosted version or paid support, where there is one, can cost money.`
    case 'source-available':
      return `Usually. You can use ${name} without paying, but its licence${tool.license ? ` (${tool.license})` : ''} limits some uses, so it is not open source. Read the licence before using it for work.`
    case 'free':
      return `Yes. ${name} is free to use, but it is not open source.${checked}`
    case 'partly-paid':
      return `Partly. ${name} has a free version, and some features or uses cost money. It is not open source.${checked}`
    case 'paid':
      return `No. ${name} has to be paid for, although the maker may offer a free trial. It is not open source.${checked}`
    default:
      return `We have not checked the price of ${name} yet. It is not open source. See the official site for current prices.`
  }
}

/** True when the record supports saying the tool can be used without paying. @param {Tool} tool */
export function hasFreeVersion(tool) {
  const access = toolAccess(tool)
  return access !== 'paid' && access !== 'unchecked'
}
