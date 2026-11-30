import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { serviceClient } from '@/lib/adminAuth';
import { welcomeNewCustomer } from '@/lib/welcome';

/**
 * POST /api/signup
 * Alta de cliente en el servidor:
 *  - crea el usuario ya confirmado (sin correo de confirmación de Supabase,
 *    que tiene límites estrictos y bloqueaba los registros nuevos)
 *  - crea/actualiza su perfil con el nombre de usuario
 *  - le envía de inmediato el correo de bienvenida con productos y cupón
 *  - devuelve la sesión para que entre directo
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const USERNAME = /^[a-z0-9._-]{3,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface Body {
  username?: string;
  email?: string;
  password?: string;
}

/** Límite sencillo por IP para evitar altas masivas. */
const attempts = new Map<string, { count: number; reset: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function throttled(ip: string): boolean {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.reset < now) {
    attempts.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  record.count += 1;
  return record.count > MAX_ATTEMPTS;
}

function fail(message: string, status: number, code: string) {
  return NextResponse.json({ ok: false, error: code, message }, { status });
}

export async function POST(req: Request) {
  const ip =
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    'desconocida';

  if (throttled(ip)) {
    return fail('Demasiados registros seguidos. Espera unos minutos e intenta de nuevo.', 429, 'TOO_MANY');
  }

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return fail('Solicitud inválida.', 400, 'BAD_REQUEST');
  }

  const username = String(body.username || '').trim().toLowerCase();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!USERNAME.test(username)) {
    return fail('El usuario debe tener 3-20 caracteres: letras, números, punto o guion.', 400, 'INVALID_USERNAME');
  }
  if (!EMAIL.test(email)) {
    return fail('Escribe un correo válido.', 400, 'INVALID_EMAIL');
  }
  if (password.length < 6) {
    return fail('La contraseña debe tener al menos 6 caracteres.', 400, 'WEAK_PASSWORD');
  }

  const svc = serviceClient();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!svc || !url || !anonKey) {
    return fail('El registro no está disponible en este momento.', 501, 'NOT_CONFIGURED');
  }

  // ¿Nombre de usuario disponible?
  const { data: taken } = await svc
    .from('profiles')
    .select('id')
    .ilike('name', username)
    .maybeSingle();
  if (taken) {
    return fail('Ese usuario ya existe. Elige otro o inicia sesión.', 409, 'USERNAME_TAKEN');
  }

  // Usuario ya confirmado: no depende del correo de Supabase.
  const { data: created, error: createError } = await svc.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: username },
  });

  if (createError || !created.user) {
    const msg = (createError?.message || '').toLowerCase();
    if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
      return fail('Ese correo ya tiene una cuenta. Inicia sesión o usa otro correo.', 409, 'EMAIL_TAKEN');
    }
    if (msg.includes('duplicate') || msg.includes('profiles_name')) {
      return fail('Ese usuario ya existe. Elige otro.', 409, 'USERNAME_TAKEN');
    }
    console.error('signup createUser:', createError?.message);
    return fail('No se pudo crear la cuenta. Intenta de nuevo.', 500, 'CREATE_FAILED');
  }

  const userId = created.user.id;

  // El trigger de la base crea el perfil; si no existe, lo creamos aquí.
  const { data: profile } = await svc
    .from('profiles')
    .select('id,name,email')
    .eq('id', userId)
    .maybeSingle();

  if (!profile) {
    const { error: profileError } = await svc
      .from('profiles')
      .insert({ id: userId, email, name: username });
    if (profileError) {
      try {
        await svc.auth.admin.deleteUser(userId);
      } catch {
        // ignorar
      }
      console.error('signup profile:', profileError.message);
      return fail('No se pudo crear el perfil. Intenta de nuevo.', 500, 'PROFILE_FAILED');
    }
  } else if (profile.name !== username || profile.email !== email) {
    await svc.from('profiles').update({ name: username, email }).eq('id', userId);
  }

  // Sesión inmediata para que entre sin confirmar nada.
  const anon = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data: signIn } = await anon.auth.signInWithPassword({ email, password });

  // Correo de bienvenida + newsletter (se espera para confirmar el envío).
  const welcome = await welcomeNewCustomer(email, username);

  return NextResponse.json({
    ok: true,
    user: { id: userId, email, name: username },
    session: signIn?.session
      ? {
          access_token: signIn.session.access_token,
          refresh_token: signIn.session.refresh_token,
        }
      : null,
    email: welcome.email,
    newsletter: welcome.newsletter,
  });
}
