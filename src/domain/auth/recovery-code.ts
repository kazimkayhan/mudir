/**
 * Owner recovery code: the offline replacement for "forgot password" emails.
 * Shown once at setup (and again after each use or renewal); only a bcrypt
 * hash is stored. 16 characters from a 31-symbol alphabet ≈ 79 bits.
 */

// No I, L, O, 0 or 1: they are easy to misread when copied by hand.
const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const RECOVERY_CODE_LENGTH = 16;
const GROUP_SIZE = 4;
// Largest multiple of the alphabet size below 256, so `byte % size` is uniform.
const UNBIASED_BYTE_LIMIT =
  Math.floor(256 / RECOVERY_ALPHABET.length) * RECOVERY_ALPHABET.length;

const SEPARATORS = /[\s\-_.]/gu;
const PERSIAN_DIGITS = /[۰-۹٠-٩]/gu;

const toAsciiDigit = (digit: string): string => {
  const code = digit.charCodeAt(0);
  // Extended (Persian) digits start at U+06F0, Arabic-Indic at U+0660.
  const zero = code >= 0x06_f0 ? 0x06_f0 : 0x06_60;
  return String(code - zero);
};

export const formatRecoveryCode = (normalized: string): string => {
  const groups: string[] = [];
  for (let start = 0; start < normalized.length; start += GROUP_SIZE) {
    groups.push(normalized.slice(start, start + GROUP_SIZE));
  }
  return groups.join("-");
};

export const generateRecoveryCode = (): string => {
  let code = "";
  while (code.length < RECOVERY_CODE_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY_CODE_LENGTH));
    for (const byte of bytes) {
      if (byte < UNBIASED_BYTE_LIMIT && code.length < RECOVERY_CODE_LENGTH) {
        code += RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
      }
    }
  }
  return formatRecoveryCode(code);
};

/** Uppercase, drop spaces and dashes, and accept Persian digits. */
export const normalizeRecoveryCode = (input: string): string =>
  input
    .replace(PERSIAN_DIGITS, toAsciiDigit)
    .replace(SEPARATORS, "")
    .toUpperCase();

export const isRecoveryCodeShape = (normalized: string): boolean =>
  normalized.length === RECOVERY_CODE_LENGTH &&
  [...normalized].every((char) => RECOVERY_ALPHABET.includes(char));
