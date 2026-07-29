import { NextResponse } from 'next/server';
import { criarClienteServidor, usuarioAtual } from '@/lib/supabase/servidor';
import { orgAtual } from '@/lib/org';

export const runtime = 'nodejs';

/** GET /api/logs → últimos logs da org atual. */
export async function GET() {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org) return NextResponse.json({ logs: [] });

  const sb = await criarClienteServidor();
  const { data, error } = await sb
    .from('logs')
    .select('*')
    .eq('org_id', org.org_id)
    .order('criado_em', { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ logs: data });
}