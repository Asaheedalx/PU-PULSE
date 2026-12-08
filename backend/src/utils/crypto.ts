import crypto from 'crypto';

// Excludes visually ambiguous characters (0, O, 1, I, L) for low-light Election Day entry
const ACTIVATION_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateInviteToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function normalizeActivationCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function generateActivationCode(): { plainCode: string; codeHint: string } {
  const randomChunk = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) {
      out += ACTIVATION_ALPHABET[bytes[i] % ACTIVATION_ALPHABET.length];
    }
    return out;
  };

  const part1 = randomChunk(4);
  const part2 = randomChunk(4);
  const plainCode = `PU-${part1}-${part2}`;
  const codeHint = `PU-${part1}-****`;

  return { plainCode, codeHint };
}

