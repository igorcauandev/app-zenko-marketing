import { NextResponse } from 'next/server';
import { criarClienteServidor } from '@/lib/supabase/servidor';

export const runtime = 'nodejs';

/**
 * POST /api/org/trocar  { org_id }
 * Grava o cookie org_atual — mas só se o usuário for membro da org pedida.
 */
export async function POST(req) {
  const sb = await criarClienteServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const { org_id } = await req.json();

  // Valida: o usuário é membro dessa org?
  const { data: membro } = await sb
    .from('membros')
    .select('org_id')
    .eq('usuario_id', user.id)
    .eq('org_id', org_id)
    .single();

  if (!membro) {
    return NextResponse.json({ erro: 'Você não pertence a essa organização.' }, { status: 403 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set('org_atual', org_id, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}