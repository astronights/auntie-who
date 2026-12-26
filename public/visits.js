import { config } from './config.js';

// Counts a visit with GoatCounter, by asking for one tiny picture. No outside script runs.
// Only for the public pages. The server also forbids it on a family's page.
export function countVisit() {
  if (!config.goatcounter || location.hostname === 'localhost') return;
  const asked = new URLSearchParams(location.search).get('ref');
  let from = /^[\w-]{1,30}$/.test(asked ?? '') ? asked : '';
  if (!from && document.referrer) {
    const { origin } = new URL(document.referrer);
    if (origin !== location.origin) from = origin;
  }
  // The account is shared with other sites, so each page is listed with this site's address.
  new Image().src = `https://${config.goatcounter}.goatcounter.com/count?${new URLSearchParams({ p: location.host + location.pathname, t: document.title, r: from, rnd: Math.random().toString(36).slice(2) })}`;
}
