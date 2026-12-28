// @ts-check
// Tools that were listed twice, and the record that stayed. A visitor who saved
// the other one keeps the bookmark. vercel.json sends the old page to the same place.
/** @type {Record<string, string>} */
export const MERGED_TOOLS = {
  automatic1111: 'stable-diffusion-webui',
  'huggingface-transformers': 'huggingface',
  'jupyter-lab': 'jupyterlab',
  borgbackup: 'borg',
  'r-studio': 'rstudio',
  photogimple: 'photogimpgimp',
  fluxcd: 'flux',
  'tiny-tiny-rss': 'tt-rss',
  anonaddy: 'addy',
  'evolution-calendar': 'evolution',
  snyk: 'snyk-cli',
}

/** @param {unknown} ids @returns {string[]} */
export const currentToolIds = (ids) =>
  Array.isArray(ids) ? [...new Set(ids.map((id) => MERGED_TOOLS[id] ?? id))] : []
