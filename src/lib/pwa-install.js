const COOLDOWN = 14 * 24 * 60 * 60 * 1000

export function shouldOfferInstall({ hasAction, installed, method, dismissedAt, now }) {
  return hasAction && !installed && Boolean(method) && (!dismissedAt || now - dismissedAt >= COOLDOWN)
}
