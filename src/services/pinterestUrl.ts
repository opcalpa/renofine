/** Pinterest addresses read without the network, so the parsing can be tested on its own. */

/**
 * Validates and normalizes a Pinterest pin URL
 */
export function parsePinterestPinUrl(url: string): string | null {
  try {
    let cleanUrl = url.trim();

    // Add protocol if missing
    if (!cleanUrl.startsWith('http')) {
      cleanUrl = 'https://' + cleanUrl;
    }

    const urlObj = new URL(cleanUrl);

    // A pin.it short link (Share in the phone app): the edge function follows it to the pin.
    if (/^pin\.it$/i.test(urlObj.hostname) && /^\/[0-9A-Za-z_-]+\/?$/.test(urlObj.pathname)) {
      return `https://pin.it${urlObj.pathname.replace(/\/$/, '')}`;
    }

    // Check if it's a Pinterest domain
    if (!urlObj.hostname.includes('pinterest')) {
      return null;
    }

    // Check for pin URL patterns:
    // pinterest.com/pin/123456/
    // pinterest.se/pin/123456/
    // www.pinterest.com/pin/123456/
    const pathParts = urlObj.pathname.split('/').filter(Boolean);

    if (pathParts[0] === 'pin' && pathParts[1]) {
      // Valid pin URL
      return `https://www.pinterest.com/pin/${pathParts[1]}/`;
    }

    return null;
  } catch {
    return null;
  }
}
