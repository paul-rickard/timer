// pin-login: email + PIN → a normal Supabase session.
// The PIN (and its lockout) is checked in Postgres by public.check_pin. On success this
// makes a one-time magic-link token *without sending an email*; the app redeems it with
// supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }).
// Deployed with verify_jwt = false: callers aren't signed in yet.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    if (parsed.default) return parsed.default;
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ status: 'error', message: 'POST only' }, 405);

  let email = '';
  let pin = '';
  try {
    const body = await req.json();
    email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 320) : '';
    pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
  } catch {
    return json({ status: 'error', message: 'Bad request' }, 400);
  }
  if (!email.includes('@') || !/^\d{4,6}$/.test(pin)) return json({ status: 'wrong' }, 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: check, error } = await admin.rpc('check_pin', { p_email: email, p_pin: pin });
  if (error) return json({ status: 'error', message: 'Could not check your PIN. Try again.' }, 500);

  const result = check as { status: string; email?: string; attempts_left?: number; retry_after_seconds?: number };
  if (result.status !== 'ok' || !result.email) {
    const code = result.status === 'locked' ? 429 : 401;
    return json({ status: result.status, attempts_left: result.attempts_left, retry_after_seconds: result.retry_after_seconds }, code);
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: result.email });
  if (linkError || !link?.properties?.hashed_token) {
    return json({ status: 'error', message: 'Could not sign you in. Try again.' }, 500);
  }
  return json({ status: 'ok', token_hash: link.properties.hashed_token });
});
