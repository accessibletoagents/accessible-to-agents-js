/**
 * Whether an IP address is inside a list of ranges ("66.249.64.0/27",
 * "2001:4860:4801:10::/64"). Plain code, no Node.js APIs, for edge runtimes.
 */

/** The address as one big number and its size in bits (32 or 128), or null. */
function parse(ip: string): { value: bigint; bits: number } | null {
  let address = ip.trim();
  // IPv4 written inside IPv6 (::ffff:1.2.3.4): check it as IPv4.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) {
    address = mapped[1];
  }
  if (address.includes('.')) {
    const parts = address.split('.');
    if (parts.length !== 4) {
      return null;
    }
    let value = 0n;
    for (const part of parts) {
      const byte = Number(part);
      if (!/^\d{1,3}$/.test(part) || byte > 255) {
        return null;
      }
      value = (value << 8n) + BigInt(byte);
    }
    return { value, bits: 32 };
  }
  if (!address.includes(':')) {
    return null;
  }
  // IPv6: expand "::" to the zero groups it stands for.
  const [head, tail, extra] = address.split('::');
  if (extra !== undefined) {
    return null;
  }
  const front = head ? head.split(':') : [];
  const back = tail !== undefined ? (tail ? tail.split(':') : []) : [];
  const missing = 8 - front.length - back.length;
  if ((tail === undefined && missing !== 0) || missing < 0) {
    return null;
  }
  const groups = [...front, ...Array(tail === undefined ? 0 : missing).fill('0'), ...back];
  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) {
      return null;
    }
    value = (value << 16n) + BigInt(parseInt(group, 16));
  }
  return { value, bits: 128 };
}

export function ipInRange(ip: string, range: string): boolean {
  const [base, prefixText] = range.split('/');
  const address = parse(ip);
  const network = parse(base ?? '');
  if (!address || !network || address.bits !== network.bits) {
    return false;
  }
  const prefix = prefixText === undefined ? network.bits : Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > network.bits) {
    return false;
  }
  const shift = BigInt(network.bits - prefix);
  return address.value >> shift === network.value >> shift;
}

export function ipInRanges(ip: string, ranges: string[]): boolean {
  return ranges.some((range) => ipInRange(ip, range));
}
