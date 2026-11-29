/**
 * Errors that aren't the site's: browser extensions (crypto wallets inject window.ethereum, other
 * add-ons run their own scripts), in-app browsers' own scripts (Facebook/Instagram inject
 * iabjs://… and their Java bridge goes away when the page closes) and cross-origin "Script error."
 * with no details. They are left out of the error log so real bugs stand out in the dashboard.
 */
export function isNoise(message: string, source?: string): boolean {
  if (/^Script error\.?$/i.test(message.trim())) return true;
  if (
    /window\.ethereum|ethereum\.|web3|metamask|__firefox__|webkit\.messageHandlers|Java object is gone/i.test(
      message,
    )
  )
    return true;
  // Our own code is served from this site (a path or http/https); any other scheme is someone else's.
  return /^(?!https?:)[a-z][a-z0-9+.-]*:\/\//i.test(source ?? "");
}
