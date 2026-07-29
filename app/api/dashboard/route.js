import { NextResponse } from 'next/server';
import { criarClienteServidor, usuarioAtual } from '@/lib/supabase/servidor';
import { orgAtual } from '@/lib/org';

export const runtime = 'nodejs';

/** GET /api/dashboard → métricas + próximas publicações da org atual. */
export async function GET() {
  const eu = await usuarioAtual();
  if (!eu) return NextResponse.json({ erro: 'Não autenticado.' }, { status: 401 });

  const org = await orgAtual();
  if (!org) {
    return NextResponse.json({
      metricas: { contas: 0, agendados: 0, publicadosMes: 0, taxa: 100 },
      proximas: [], temConta: false,
    });
  }

  const sb = await criarClienteServidor();
  const agora = new Date().toISOString();
  const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const oid = org.org_id;

  const [contas, agendados, publicadosMes, destinos] = await Promise.all([
    sb.from('contas_visiveis').select('id', { count: 'exact', head: true }).eq('org_id', oid),
    sb.from('posts').select('id', { count: 'exact', head: true }).eq('org_id', oid).eq('status', 'agendado'),
    sb.from('posts').select('id', { count: 'exact', head: true }).eq('org_id', oid).eq('status', 'publicado').gte('agendado_para', inicioMes),
    sb.from('post_destinos').select('status').eq('org_id', oid),
  ]);

  const linhas = destinos.data ?? [];
  const ok = linhas.filter((d) => d.status === 'publicado').length;
  const falhou = linhas.filter((d) => d.status === 'falhou').length;
  const taxa = ok + falhou > 0 ? Math.round((ok / (ok + falhou)) * 100) : 100;

  const { data: prox } = await sb
    .from('posts')
    .select('*, post_destinos(conta:contas_visiveis(usuario, nome_exibicao, rede))')
    .eq('org_id', oid)
    .eq('status', 'agendado')
    .gte('agendado_para', agora)
    .order('agendado_para', { ascending: true })
    .limit(5);

  return NextResponse.json({
    metricas: { contas: contas.count ?? 0, agendados: agendados.count ?? 0, publicadosMes: publicadosMes.count ?? 0, taxa },
    proximas: prox ?? [],
    temConta: (contas.count ?? 0) > 0,
  });
}