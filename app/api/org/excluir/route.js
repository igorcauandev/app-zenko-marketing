import { NextResponse } from 'next/server';
import { usuarioAtual } from '@/lib/supabase/servidor';
import { criarClienteAdmin, registrar } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

/**
 * POST /api/org/excluir { org_id, confirmacao }
 * Exclui uma organização e TUDO dela (cascata). Irreversível.
 * Só o dono pode. Exige confirmação = nome exato da org. Não deixa excluir
 * a última org do usuário.
 */
export async function POST(req) {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const { org_id, confirmacao } = await req.json();
  const admin = criarClienteAdmin();

  // 1. É dono desta org?
  const { data: membro } = await admin
    .from('membros')
    .select('papel')
    .eq('org_id', org_id)
    .eq('usuario_id', eu.usuario.id)
    .maybeSingle();

  if (!membro || membro.papel !== 'dono') {
    return NextResponse.json({ erro: 'Só o dono pode excluir a organização.' }, { status: 403 });
  }

  // 2. Não é a última org do usuário?
  const { count } = await admin
    .from('membros')
    .select('id', { count: 'exact', head: true })
    .eq('usuario_id', eu.usuario.id);

  if ((count ?? 0) <= 1) {
    return NextResponse.json({
      erro: 'Você não pode excluir sua única organização.',
    }, { status: 403 });
  }

  // 3. A confirmação bate com o nome da org?
  const { data: org } = await admin
    .from('organizacoes')
    .select('nome')
    .eq('id', org_id)
    .single();

  if (!org) return NextResponse.json({ erro: 'Organização não encontrada.' }, { status: 404 });

  if (confirmacao?.trim() !== org.nome) {
    return NextResponse.json({
      erro: 'O nome digitado não confere. A exclusão foi cancelada.',
    }, { status: 422 });
  }

  // 4. Exclui. O cascade leva contas, posts, mídias, destinos, logs, membros.
  const { error } = await admin.from('organizacoes').delete().eq('id', org_id);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });

  await registrar(admin, {
    evento: 'org_excluida',
    detalhe: { nome: org.nome, por: eu.usuario.email },
  });

  return NextResponse.json({ ok: true });
}