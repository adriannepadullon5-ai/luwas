/**
 * True when the URL points at this device or a private home/campus network address
 * (localhost, 10.x, 172.16–31.x, 192.168.x, 169.254.x, or a *.local name).
 * Used to decide whether plain http:// is acceptable in a demo build.
 */
export function isPrivateNetworkHost(url: string): boolean {
  const match = /^https?:\/\/(?:[^/@\s]*@)?(\[[^\]]+\]|[^/:\s]+)/i.exec(url);
  if (!match) return false;
  const host = match[1].toLowerCase();
  if (host === 'localhost' || host === '[::1]' || host.endsWith('.local')) return true;
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) return false;
  const [a, b] = parts.map(Number);
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}
