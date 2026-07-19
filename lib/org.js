import { criarClienteServidor } from '@/lib/supabase/servidor';

/**
 * Descobre a organização "atual" do usuário logado.
 *
 * Versão simples: pega a primeira org onde ele é membro (ordenada por criação).
 * Quando entrar o seletor de org (multi-workspace), esta função passa a ler a
 * escolha do usuário; por ora, automático.
 *
 * @returns { org_id, papel } ou null se o usuário não é membro de nenhuma org.
 */
export async function orgAtual() {
  const sb = await criarClienteServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;

  const { data } = await sb
    .from('membros')
    .select('org_id, papel, organizacoes(nome, slug, plano)')
    .eq('usuario_id', user.id)
    .order('criado_em', { ascending: true })
    .limit(1)
    .single();

  if (!data) return null;

  return {
    org_id: data.org_id,
    papel: data.papel,
    org: data.organizacoes,
    usuario_id: user.id,
  };
}