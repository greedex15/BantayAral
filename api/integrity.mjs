import { createHmac, timingSafeEqual } from 'node:crypto';

export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function signIntegrity(value, secret) {
  return createHmac('sha256', secret).update(canonicalJson(value)).digest('hex');
}

export function verifyIntegrity(value, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(signature, 'hex');
  const actual = Buffer.from(signIntegrity(value, secret), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
