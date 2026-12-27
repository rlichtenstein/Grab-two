// Checks that a purchase really comes from Apple. The iPhone app sends the signed receipt of each sale; this follows the signature back to Apple's own root certificate.
import { X509Certificate, verify } from 'node:crypto';

const ROOT = '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79'; // Apple Root CA - G3
// marks Apple puts in the certificates it uses for the App Store, 1.2.840.113635.100.6.11.1 and 1.2.840.113635.100.6.2.1. Other Apple certificates share the root.
const LEAF = Buffer.from('060a2a864886f76364060b01', 'hex'), MIDDLE = Buffer.from('060a2a864886f76364060201', 'hex');
const BUNDLES = ['com.rlichtenstein.grabtwo', 'com.rlichtenstein.grabtwo.dev'];
const PACK = /^com\.rlichtenstein\.grabtwo\.battles(25|100)$/;
const no = why => { console.error('receipt refused:', why); throw { code: 'receipt' } };
const part = s => JSON.parse(Buffer.from(s, 'base64url').toString());

export function receipt(jws, root = ROOT, now = new Date()) {
  const [h, p, s, more] = String(jws || '').split('.');
  if (!s || more !== undefined) no('not a receipt');
  let head, t;
  try { head = part(h); t = part(p) } catch { no('unreadable') }
  // Xcode's pretend store signs with a throwaway certificate. Only a server on a developer's own Mac may believe it.
  if (!(t.environment === 'Xcode' && process.env.GT_LOCAL_TEST && !process.env.VERCEL)) {
    let certs;
    try { certs = head.x5c.map(c => new X509Certificate(Buffer.from(c, 'base64'))) } catch { no('bad certificates') }
    const [leaf, middle, top] = certs;
    if (head.alg !== 'ES256' || certs.length !== 3 || top.fingerprint256 !== root) no('not from Apple');
    if (!leaf.raw.includes(LEAF) || !middle.raw.includes(MIDDLE) || !middle.ca) no('wrong kind of certificate');
    if (!leaf.verify(middle.publicKey) || !leaf.checkIssued(middle) || !middle.verify(top.publicKey) || !middle.checkIssued(top)) no('broken chain');
    const at = new Date(Math.min(+t.signedDate || 0, +now)); // the certificate must have been good when Apple signed
    if (certs.some(c => at < new Date(c.validFrom) || at > new Date(c.validTo))) no('expired');
    if (!verify('sha256', Buffer.from(h + '.' + p), { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))) no('bad signature');
  }
  const battles = +PACK.exec(t.productId)?.[1];
  if (!BUNDLES.includes(t.bundleId) || !battles || !t.transactionId) no('not one of our packs');
  return { id: 'apple:' + (t.environment === 'Production' ? '' : t.environment + ':') + t.transactionId + (t.environment === 'Xcode' ? ':' + t.purchaseDate : ''), // the pretend store starts counting again every time
    battles: battles * Math.max(1, t.quantity | 0), refunded: !!t.revocationDate, test: t.environment !== 'Production',
    cents: t.price ? Math.round(t.price / 10) : null, currency: t.currency?.toLowerCase() };
}
