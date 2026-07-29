import { NextResponse } from 'next/server';
import { criarClienteServidor, usuarioAtual } from '@/lib/supabase/servidor';
import { orgAtual } from '@/lib/org';

export const runtime = 'nodejs';

/**
 * GET /api/contas → lista as contas conectadas da ORG ATUAL.
 * Lê da view contas_visiveis (que não tem a coluna do token) e filtra pela
 * org selecionada no seletor — senão traria as contas de todas as orgs do
 * usuário, misturadas.
 */
export async function GET() {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org) return NextResponse.json({ contas: [] });

  const sb = await criarClienteServidor();
  const { data, error } = await sb
    .from('contas_visiveis')
    .select('*')
    .eq('org_id', org.org_id)
    .order('rede')
    .order('nome_exibicao');

  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ contas: data });
}