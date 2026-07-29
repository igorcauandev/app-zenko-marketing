import { cookies } from 'next/headers';
import { criarClienteServidor } from '@/lib/supabase/servidor';

/**
 * Descobre a organização "atual" do usuário logado.
 *
 * Ordem: tenta o cookie `org_atual` (a org que o usuário escolheu no seletor);
 * VALIDA que ele é mesmo membro dela; se não for válido, cai na primeira org.
 * Nunca confia no cookie sem checar — senão alguém forjaria o ID de outra org.
 *
 * @returns { org_id, papel, org, usuario_id, orgs } ou null.
 */
export async function orgAtual() {
  const sb = await criarClienteServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;

  // Todas as orgs onde o usuário é membro (usado pelo seletor).
  const { data: membros } = await sb
    .from('membros')
    .select('org_id, papel, organizacoes(id, nome, slug, plano)')
    .eq('usuario_id', user.id)
    .order('criado_em', { ascending: true });

  if (!membros || membros.length === 0) return null;

  // Tenta a org do cookie — mas só se o usuário for membro dela.
  const jar = await cookies();
  const escolhida = jar.get('org_atual')?.value;
  const valida = membros.find((m) => m.org_id === escolhida);
  const atual = valida || membros[0]; // fallback: primeira org

  return {
    org_id: atual.org_id,
    papel: atual.papel,
    org: atual.organizacoes,
    usuario_id: user.id,
    // lista pro seletor: id, nome, papel de cada org do usuário
    orgs: membros.map((m) => ({
      id: m.org_id, nome: m.organizacoes.nome,
      slug: m.organizacoes.slug, papel: m.papel,
    })),
  };
}