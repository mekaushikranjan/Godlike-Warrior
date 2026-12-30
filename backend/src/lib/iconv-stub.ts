export function encodingExists(encoding: string): boolean {
  const norm = String(encoding || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return norm === 'utf8' || norm === 'ascii' || norm === 'latin1' || norm === 'iso88591';
}

export function getDecoder(encoding: string) {
  const norm = String(encoding || 'utf-8').toLowerCase();
  const label = norm === 'latin1' ? 'iso-8859-1' : norm === 'ascii' ? 'ascii' : 'utf-8';
  const decoder = new TextDecoder(label);
  return {
    write(buf: Uint8Array) {
      return decoder.decode(buf, { stream: true });
    },
    end() {
      return decoder.decode();
    },
  };
}

export function decode(buf: Uint8Array, encoding = 'utf-8'): string {
  return new TextDecoder(encoding).decode(buf);
}

export function encode(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

export default { encodingExists, getDecoder, decode, encode };
