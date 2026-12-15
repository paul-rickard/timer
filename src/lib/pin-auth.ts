import type { PinResult } from './pin';
import { supabase, supabaseAnonKey, supabaseUrl } from './supabase';

/** Sign in with email + PIN via the pin-login Edge Function (no email is sent). */
export async function signInWithPin(email: string, pin: string): Promise<PinResult> {
  let body: { status?: string; token_hash?: string; attempts_left?: number; retry_after_seconds?: number; message?: string };
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/pin-login`, {
      method: 'POST',
      headers: { apikey: supabaseAnonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), pin }),
    });
    body = await res.json().catch(() => ({}));
  } catch {
    return { status: 'error', message: 'Couldn’t reach the server. Check your connection and try again.' };
  }
  switch (body.status) {
    case 'ok': {
      if (!body.token_hash) break;
      const { error } = await supabase.auth.verifyOtp({ token_hash: body.token_hash, type: 'magiclink' });
      return error ? { status: 'error', message: error.message } : { status: 'ok' };
    }
    case 'wrong':
      return { status: 'wrong', attemptsLeft: body.attempts_left };
    case 'locked':
      return { status: 'locked', retryAfterSeconds: body.retry_after_seconds ?? 900 };
    case 'reset':
      return { status: 'reset' };
  }
  return { status: 'error', message: body.message ?? 'Something went wrong. Try again.' };
}
