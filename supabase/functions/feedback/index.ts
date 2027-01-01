// Edge function "feedback": saves a report for the signed-in user (through row level security, as that user), then
// emails a copy to the owner through Resend. Secrets, set in the Supabase dashboard (Edge Functions > Secrets), never here:
//   RESEND_API_KEY  a Resend API key that can send from bbqsauce.fit
//   FEEDBACK_TO     the address that gets the copies
// If either is missing the report is still saved; it just isn't emailed.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': 'https://bbqsauce.fit',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const LABEL: Record<string, string> = { problem: 'Problem', idea: 'Idea', other: 'Feedback' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try {
    const auth = req.headers.get('Authorization') || '';
    const key = Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '';
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, key, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sb.auth.getUser(auth.replace(/^Bearer /, ''));
    if (!user) return json({ error: 'Sign in to send feedback.' }, 401);

    const { kind, message, context } = await req.json();
    const { data, error } = await sb.from('feedback').insert({ kind, message, context }).select('id').single();
    if (error) return json({ error: error.message }, 400);

    const rk = Deno.env.get('RESEND_API_KEY'), to = Deno.env.get('FEEDBACK_TO');
    let mailed = false;
    if (rk && to) {
      const first = String(message).split('\n')[0].slice(0, 70);
      const ctx = context ? Object.entries(context).map(([k, v]) => `${k}: ${v}`).join('\n') : '';
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + rk, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Fit R Good <login@bbqsauce.fit>',
          to: [to],
          reply_to: user.email,
          subject: `Fit R Good ${LABEL[kind] || 'Feedback'} #${data.id}: ${first}`,
          text: `${LABEL[kind] || 'Feedback'} from ${user.email}\n\n${message}\n\n---\n${ctx}\nReport #${data.id}. Reply to this email to answer them.`,
        }),
      });
      mailed = r.ok;
    }
    return json({ ok: true, id: data.id, mailed });
  } catch (_e) {
    return json({ error: 'Could not send. Try again.' }, 400);
  }
});
