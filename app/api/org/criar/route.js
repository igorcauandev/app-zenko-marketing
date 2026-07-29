import { NextResponse } from 'next/server';
import { usuarioAtual } from '@/lib/supabase/servidor';
import { criarClienteAdmin, registrar } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

// Teto simples pra evitar abuso no gratuito. Ajuste quando os planos forem definidos.
const MAX_ORGS_POR_USUARIO = 3;

/** POST /api/org/criar { nome } → cria a org e põe o usuário como dono. */
export async function POST(req) {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const { nome } = await req.json();
  if (!nome || nome.trim().length < 2) {
    return NextResponse.json({ erro: 'Dê um nome com pelo menos 2 caracteres.' }, { status: 422 });
  }

  const admin = criarClienteAdmin();

  // Trava de abuso: quantas orgs este usuário já criou?
  const { count } = await admin
    .from('organizacoes')
    .select('id', { count: 'exact', head: true })
    .eq('criado_por', eu.usuario.id);

  if ((count ?? 0) >= MAX_ORGS_POR_USUARIO) {
    return NextResponse.json({
      erro: `Limite de ${MAX_ORGS_POR_USUARIO} organizações por usuário atingido.`,
    }, { status: 403 });
  }

  // Gera um slug único a partir do nome.
  const base = nome.trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')  // tira acentos
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || 'org';
  const slug = `${base}-${Math.random().toString(36).slice(2, 7)}`;

  const { data: org, error } = await admin
    .from('organizacoes')
    .insert({ nome: nome.trim(), slug, plano: 'gratuito', status: 'ativa', creditos_totais: 0, criado_por: eu.usuario.id })
    .select()
    .single();

  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });

  // O criador vira dono.
  const { error: e2 } = await admin
    .from('membros')
    .insert({ org_id: org.id, usuario_id: eu.usuario.id, papel: 'dono' });

  if (e2) {
    await admin.from('organizacoes').delete().eq('id', org.id); // rollback
    return NextResponse.json({ erro: e2.message }, { status: 500 });
  }

  await registrar(admin, {
    evento: 'org_criada', detalhe: { nome: nome.trim(), por: eu.usuario.email },
  });

  return NextResponse.json({ ok: true, org: { id: org.id, nome: org.nome } });
}