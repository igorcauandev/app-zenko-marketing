import { NextResponse } from 'next/server';
import { usuarioAtual } from '@/lib/supabase/servidor';
import { orgAtual } from '@/lib/org';
import { criarClienteAdmin, registrar } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

/** GET /api/equipe → membros da org atual. */
export async function GET() {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org) return NextResponse.json({ membros: [], meuPapel: null });

  const admin = criarClienteAdmin();

  // Membros da org + dados do perfil e e-mail de cada um.
  const { data: membros, error: errMembros } = await admin
    .from('membros')
    .select('id, papel, usuario_id, criado_em')
    .eq('org_id', org.org_id)
    .order('criado_em', { ascending: true });

  if (errMembros) {
    return NextResponse.json({ erro: errMembros.message }, { status: 500 });
  }

  // Busca os e-mails (ficam em auth.users, só a service_role lê).
  const enriquecidos = [];
  for (const m of membros ?? []) {
    const { data: u } = await admin.auth.admin.getUserById(m.usuario_id);
    const { data: perfil } = await admin
      .from('perfis').select('nome').eq('id', m.usuario_id).maybeSingle();

    enriquecidos.push({
      id: m.id,
      usuario_id: m.usuario_id,
      papel: m.papel,
      nome: perfil?.nome || u?.user?.email?.split('@')[0] || '—',
      email: u?.user?.email ?? '—',
      sou_eu: m.usuario_id === eu.usuario.id,
    });
  }

  return NextResponse.json({ membros: enriquecidos, meuPapel: org.papel, orgNome: org.org.nome });
}

/** POST /api/equipe { email, papel } → adiciona quem JÁ TEM conta. */
export async function POST(req) {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org) return NextResponse.json({ erro: 'Sem organização.' }, { status: 403 });
  if (!['dono', 'admin'].includes(org.papel)) {
    return NextResponse.json({ erro: 'Só dono ou admin podem convidar.' }, { status: 403 });
  }

  const { email, papel = 'editor' } = await req.json();
  if (!email) return NextResponse.json({ erro: 'Informe o e-mail.' }, { status: 422 });
  if (!['admin', 'editor', 'leitor'].includes(papel)) {
    return NextResponse.json({ erro: 'Papel inválido.' }, { status: 422 });
  }

  const admin = criarClienteAdmin();

  // Procura o usuário pelo e-mail (versão simples: precisa já ter conta).
  const { data: lista } = await admin.auth.admin.listUsers();
  const alvo = lista?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  if (!alvo) {
    return NextResponse.json({
      erro: 'Não há usuário com esse e-mail. Por enquanto, a pessoa precisa ter conta antes de ser adicionada.',
    }, { status: 404 });
  }

  // Já é membro?
  const { data: jaMembro } = await admin
    .from('membros')
    .select('id')
    .eq('org_id', org.org_id)
    .eq('usuario_id', alvo.id)
    .maybeSingle();

  if (jaMembro) {
    return NextResponse.json({ erro: 'Essa pessoa já faz parte da equipe.' }, { status: 409 });
  }

  const { error } = await admin
    .from('membros')
    .insert({ org_id: org.org_id, usuario_id: alvo.id, papel });

  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });

  await registrar(admin, {
    evento: 'membro_adicionado',
    detalhe: { org_id: org.org_id, email, papel, por: eu.usuario.email },
  });

  return NextResponse.json({ ok: true });
}

/** PATCH /api/equipe { membro_id, papel } → muda o papel de um membro. */
export async function PATCH(req) {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org || !['dono', 'admin'].includes(org.papel)) {
    return NextResponse.json({ erro: 'Sem permissão.' }, { status: 403 });
  }

  const { membro_id, papel } = await req.json();
  if (!['admin', 'editor', 'leitor'].includes(papel)) {
    return NextResponse.json({ erro: 'Papel inválido.' }, { status: 422 });
  }

  const admin = criarClienteAdmin();

  // Não deixa mexer no dono.
  const { data: alvo } = await admin.from('membros').select('papel, org_id').eq('id', membro_id).single();
  if (!alvo || alvo.org_id !== org.org_id) {
    return NextResponse.json({ erro: 'Membro não encontrado.' }, { status: 404 });
  }
  if (alvo.papel === 'dono') {
    return NextResponse.json({ erro: 'O papel do dono não pode ser alterado.' }, { status: 403 });
  }

  const { error } = await admin.from('membros').update({ papel }).eq('id', membro_id);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/equipe?membro_id=... → remove um membro (não o dono). */
export async function DELETE(req) {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org || !['dono', 'admin'].includes(org.papel)) {
    return NextResponse.json({ erro: 'Sem permissão.' }, { status: 403 });
  }

  const membroId = new URL(req.url).searchParams.get('membro_id');
  const admin = criarClienteAdmin();

  const { data: alvo } = await admin.from('membros').select('papel, org_id').eq('id', membroId).single();
  if (!alvo || alvo.org_id !== org.org_id) {
    return NextResponse.json({ erro: 'Membro não encontrado.' }, { status: 404 });
  }
  if (alvo.papel === 'dono') {
    return NextResponse.json({ erro: 'O dono não pode ser removido.' }, { status: 403 });
  }

  const { error } = await admin.from('membros').delete().eq('id', membroId);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}