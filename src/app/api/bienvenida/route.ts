import { NextResponse } from 'next/server';
import { welcomeNewCustomer } from '@/lib/welcome';

/**
 * POST /api/bienvenida
 * Envía el correo de bienvenida y suscribe al newsletter.
 * El alta nueva usa /api/signup, que llama a la misma función.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(req: Request) {
  let body: { email?: string; name?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const name = String(body.name || '').trim() || 'amigo';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: 'INVALID_EMAIL' }, { status: 400 });
  }

  const results = await welcomeNewCustomer(email, name);
  return NextResponse.json(results);
}
