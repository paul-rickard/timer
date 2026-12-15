/** PIN rules, mirrored from the database (private.pin_is_weak / public.set_pin). */

export const PIN_MIN = 4;
export const PIN_MAX = 6;

export function isPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/** '1111', '1234', '987654' and the like. */
export function isWeakPin(pin: string): boolean {
  return /^(\d)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);
}

/** Why a new PIN can't be used, or null if it's fine. */
export function newPinProblem(pin: string, confirm: string): string | null {
  if (!isPinFormat(pin)) return `Use ${PIN_MIN} to ${PIN_MAX} digits.`;
  if (isWeakPin(pin)) return 'Too easy to guess. Avoid repeats and runs like 1234.';
  if (confirm.length >= pin.length && confirm !== pin) return 'The two PINs don’t match.';
  if (confirm !== pin) return null; // still typing the confirmation
  return null;
}

export type PinResult =
  | { status: 'ok' }
  | { status: 'wrong'; attemptsLeft?: number }
  | { status: 'locked'; retryAfterSeconds: number }
  | { status: 'reset' }
  | { status: 'error'; message: string };

/** What to tell someone after a PIN sign-in attempt. */
export function pinResultMessage(r: PinResult): string | null {
  switch (r.status) {
    case 'ok':
      return null;
    case 'wrong':
      return r.attemptsLeft != null && r.attemptsLeft <= 2
        ? `Email or PIN isn’t right. ${r.attemptsLeft} ${r.attemptsLeft === 1 ? 'try' : 'tries'} left before a 15-minute pause.`
        : 'Email or PIN isn’t right. First time here? Use “Email me a sign-in link”.';
    case 'locked': {
      const mins = Math.max(1, Math.ceil(r.retryAfterSeconds / 60));
      return `Too many wrong PINs. Try again in ${mins} minute${mins === 1 ? '' : 's'}, or use “Email me a sign-in link”.`;
    }
    case 'reset':
      return 'Too many wrong PINs, so your PIN was cleared. Use “Email me a sign-in link”, then choose a new PIN.';
    case 'error':
      return r.message;
  }
}
