'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/ToastProvider';
import { criarClienteNavegador } from '@/lib/supabase/navegador';

/**
 * Configurações. Mostra o usuário real (perfil + papel vindo do banco).
 * A parte de Equipe (convidar, trocar papéis) está marcada como "em breve" —
 * mexe com o Auth do Supabase e entra numa fase seguinte.
 */

const ABAS = ['Perfil', 'Equipe', 'Organização', 'Notificações', 'Segurança'];

const PAPEL_ROTULO = {
  admin: 'Administrador',
  editor: 'Editor',
  leitor: 'Leitor',
};

function OrgConfig() {
  const toast = useToast();
  const [info, setInfo] = useState(null);
  const [confirmacao, setConfirmacao] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const [modalAberto, setModalAberto] = useState(false);

  useEffect(() => {
    fetch('/api/org/atual')
      .then((r) => r.json())
      .then((d) => { if (!d.erro) setInfo(d); })
      .catch(() => {});
  }, []);

  const souDono = info?.atual?.papel === 'dono';
  const ultimaOrg = info?.orgs?.length <= 1;

  async function excluir() {
    setExcluindo(true);
    try {
      const r = await fetch('/api/org/excluir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ org_id: info.atual.id, confirmacao }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      window.location.reload(); // some do seletor, cai em outra org
    } catch (err) {
      toast(err.message);
      setExcluindo(false);
    }
  }

  if (!info) return <div className="card" role="tabpanel"><p style={{ color: 'var(--muted)' }}>Carregando…</p></div>;

  return (
    <div className="card" role="tabpanel">
      <h2 style={{ marginBottom: 4 }}>{info.atual.nome}</h2>
      <p className="card-sub">Configurações desta organização</p>

      <div className="field">
        <label>Seu papel aqui</label>
        <div><span className="badge b-info"><span className="dt" aria-hidden="true" />
          {info.atual.papel === 'dono' ? 'Dono' : info.atual.papel}</span></div>
      </div>

      {/* Zona de perigo */}
      <div className="zona-perigo">
        <h3>Zona de perigo</h3>
        {!souDono ? (
          <p className="zp-nota">Só o dono da organização pode excluí-la.</p>
        ) : ultimaOrg ? (
          <p className="zp-nota">Você não pode excluir sua única organização. Crie outra antes.</p>
        ) : (
          <>
            <p className="zp-nota">
              Excluir a organização apaga <b>tudo</b> dela — contas conectadas, posts,
              agendamentos e histórico. Esta ação não pode ser desfeita.
            </p>
            <button type="button" className="btn-perigo" onClick={() => setModalAberto(true)}>
              Excluir organização
            </button>
          </>
        )}
      </div>

      {modalAberto && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="del-titulo"
          onClick={(e) => { if (e.target === e.currentTarget) setModalAberto(false); }}>
          <div className="modal-box">
            <h2 id="del-titulo" style={{ marginBottom: 6 }}>Excluir “{info.atual.nome}”?</h2>
            <p className="card-sub">
              Isto apaga permanentemente todos os dados desta organização. Para confirmar,
              digite o nome exato: <b>{info.atual.nome}</b>
            </p>
            <div className="field">
              <label htmlFor="conf-nome">Nome da organização</label>
              <input className="input" id="conf-nome" autoFocus
                value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)}
                placeholder={info.atual.nome} />
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="btn btn--ghost"
                onClick={() => { setModalAberto(false); setConfirmacao(''); }}
                disabled={excluindo}>Cancelar</button>
              <button type="button" className="btn-perigo"
                onClick={excluir}
                disabled={excluindo || confirmacao.trim() !== info.atual.nome}>
                {excluindo ? 'Excluindo…' : 'Excluir para sempre'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Equipe() {
  const toast = useToast();
  const [membros, setMembros] = useState([]);
  const [meuPapel, setMeuPapel] = useState(null);
  const [orgNome, setOrgNome] = useState('');
  const [carregando, setCarregando] = useState(true);

  const [email, setEmail] = useState('');
  const [papel, setPapel] = useState('editor');
  const [convidando, setConvidando] = useState(false);

  async function carregar() {
    const r = await fetch('/api/equipe');
    const d = await r.json();
    if (d.erro) { toast(d.erro); return; }
    setMembros(d.membros ?? []);
    setMeuPapel(d.meuPapel);
    setOrgNome(d.orgNome ?? '');
    setCarregando(false);
  }

  useEffect(() => { carregar().catch(() => setCarregando(false)); }, []);

  const podeGerenciar = meuPapel === 'dono' || meuPapel === 'admin';

  async function convidar(e) {
    e.preventDefault();
    if (!email) return;
    setConvidando(true);
    try {
      const r = await fetch('/api/equipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, papel }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      toast('Membro adicionado.');
      setEmail('');
      carregar();
    } catch (err) {
      toast(err.message);
    } finally {
      setConvidando(false);
    }
  }

  async function mudarPapel(membroId, novoPapel) {
    const r = await fetch('/api/equipe', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membro_id: membroId, papel: novoPapel }),
    });
    const d = await r.json();
    if (!r.ok) { toast(d.erro); return; }
    carregar();
  }

  async function remover(membroId, nome) {
    if (!confirm(`Remover ${nome} da equipe?`)) return;
    const r = await fetch(`/api/equipe?membro_id=${membroId}`, { method: 'DELETE' });
    const d = await r.json();
    if (!r.ok) { toast(d.erro); return; }
    toast('Membro removido.');
    carregar();
  }

  const PAPEL_ROTULO = { dono: 'Dono', admin: 'Administrador', editor: 'Editor', leitor: 'Leitor' };

  return (
    <div className="card" role="tabpanel">
      <h2 style={{ marginBottom: 4 }}>Equipe de {orgNome}</h2>
      <p className="card-sub">Quem tem acesso a esta organização</p>

      {podeGerenciar && (
        <form onSubmit={convidar} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 24 }}>
          <div className="field" style={{ margin: 0, flex: '1 1 240px' }}>
            <label htmlFor="conv-email">Adicionar por e-mail</label>
            <input className="input" id="conv-email" type="email"
              placeholder="pessoa@email.com (precisa já ter conta)"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field" style={{ margin: 0, width: 140 }}>
            <label htmlFor="conv-papel">Papel</label>
            <select className="org-dropdown" id="conv-papel" value={papel}
              onChange={(e) => setPapel(e.target.value)}>
              <option value="admin">Administrador</option>
              <option value="editor">Editor</option>
              <option value="leitor">Leitor</option>
            </select>
          </div>
          <button type="submit" className="btn btn--primary" disabled={convidando}>
            {convidando ? 'Adicionando…' : 'Adicionar'}
          </button>
        </form>
      )}

      <div aria-live="polite">
        {carregando && <p style={{ color: 'var(--muted)' }}>Carregando…</p>}

        {!carregando && membros.map((m) => (
          <div className="acct-card" key={m.id} style={{ marginBottom: 10 }}>
            <span className="av" aria-hidden="true">
              {(m.nome || m.email)[0].toUpperCase()}
            </span>
            <span className="info">
              <b>{m.nome}{m.sou_eu ? ' (você)' : ''}</b>
              <span>{m.email}</span>
            </span>

            {m.papel === 'dono' || !podeGerenciar || m.sou_eu ? (
              <span className="badge b-info" style={{ marginRight: 8 }}>
                <span className="dt" aria-hidden="true" />
                {PAPEL_ROTULO[m.papel]}
              </span>
            ) : (
              <>
                <select className="org-dropdown" style={{ width: 150, marginRight: 8 }}
                  value={m.papel} onChange={(e) => mudarPapel(m.id, e.target.value)}
                  aria-label={`Papel de ${m.nome}`}>
                  <option value="admin">Administrador</option>
                  <option value="editor">Editor</option>
                  <option value="leitor">Leitor</option>
                </select>
                <button type="button" className="btn btn--ghost btn--sm"
                  onClick={() => remover(m.id, m.nome)}>Remover</button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Configuracoes() {
  const toast = useToast();
  const [aba, setAba] = useState('Perfil');
  const [perfil, setPerfil] = useState(null);
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    async function carregar() {
      const sb = criarClienteNavegador();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;

      const { data: p } = await sb
        .from('perfis')
        .select('nome, papel')
        .eq('id', user.id)
        .single();

      setPerfil({ email: user.email, nome: p?.nome ?? '', papel: p?.papel ?? 'leitor' });
      setNome(p?.nome ?? '');
    }
    carregar().catch(() => toast('Não consegui carregar o perfil.'));
  }, [toast]);

  async function salvarNome() {
    setSalvando(true);
    try {
      const sb = criarClienteNavegador();
      const { data: { user } } = await sb.auth.getUser();
      const { error } = await sb.from('perfis').update({ nome }).eq('id', user.id);
      if (error) throw error;
      setPerfil((p) => ({ ...p, nome }));
      toast('Nome atualizado.');
    } catch (e) {
      toast(`Não deu para salvar: ${e.message}`);
    } finally {
      setSalvando(false);
    }
  }

  async function sair() {
    const sb = criarClienteNavegador();
    await sb.auth.signOut();
    window.location.href = '/login';
  }

  // Navegação por seta nas abas (acessibilidade — igual ao resto do painel).
  function navegarAbas(e) {
    const i = ABAS.indexOf(aba);
    if (e.key === 'ArrowRight') setAba(ABAS[(i + 1) % ABAS.length]);
    if (e.key === 'ArrowLeft') setAba(ABAS[(i - 1 + ABAS.length) % ABAS.length]);
  }

  return (
    <section aria-labelledby="h-config">
      <div className="view-head">
        <h1 id="h-config">Configurações</h1>
        <p>Seu perfil e as preferências do painel</p>
      </div>

      <div className="tabs" role="tablist" aria-label="Seções das configurações" onKeyDown={navegarAbas}
        style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid #ffffff18' }}>
        {ABAS.map((nome) => (
          <button key={nome} role="tab" type="button"
            aria-selected={aba === nome}
            tabIndex={aba === nome ? 0 : -1}
            className={`tab${aba === nome ? ' active' : ''}`}
            onClick={() => setAba(nome)}
            style={{
              padding: '10px 16px', background: 'none', border: 'none', color: 'inherit',
              cursor: 'pointer', fontWeight: aba === nome ? 700 : 400,
              borderBottom: aba === nome ? '2px solid var(--foam)' : '2px solid transparent',
            }}>
            {nome}
          </button>
        ))}
      </div>

      {/* PERFIL */}
      {aba === 'Perfil' && (
        <div className="card" role="tabpanel">
          {!perfil ? (
            <p style={{ color: 'var(--muted)' }}>Carregando…</p>
          ) : (
            <>
              <div className="field">
                <label htmlFor="cfg-nome">Nome</label>
                <input className="input" id="cfg-nome" value={nome}
                  onChange={(e) => setNome(e.target.value)} />
              </div>

              <div className="field">
                <label htmlFor="cfg-email">E-mail</label>
                <input className="input" id="cfg-email" value={perfil.email} disabled
                  aria-describedby="email-nota" />
                <div className="field-foot">
                  <span id="email-nota">O e-mail de acesso não pode ser alterado por aqui.</span>
                </div>
              </div>

              <div className="field">
                <label>Seu papel</label>
                <div>
                  <span className="badge b-info">
                    <span className="dt" aria-hidden="true" />
                    {PAPEL_ROTULO[perfil.papel] ?? perfil.papel}
                  </span>
                </div>
              </div>

              <button type="button" className="btn btn--primary" onClick={salvarNome} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar alterações'}
              </button>
            </>
          )}
        </div>
      )}

      {/* EQUIPE */}
      {aba === 'Equipe' && <Equipe />}
      {aba === 'Organização' && <OrgConfig />}

      {/* NOTIFICAÇÕES — em breve */}
      {aba === 'Notificações' && (
        <div className="card" role="tabpanel">
          <div className="callout" style={{ marginBottom: 0 }}>
            <span>
              <b>Em breve.</b> Avisos por e-mail quando uma publicação for feita ou falhar
              estão em desenvolvimento.
            </span>
          </div>
        </div>
      )}

      {/* SEGURANÇA */}
      {aba === 'Segurança' && (
        <div className="card" role="tabpanel">
          <h2 style={{ marginBottom: 6 }}>Sessão</h2>
          <p className="card-sub">Encerre sua sessão neste dispositivo.</p>
          <button type="button" className="btn btn--ghost" onClick={sair}>
            Sair da conta
          </button>
        </div>
      )}
    </section>
  );
}