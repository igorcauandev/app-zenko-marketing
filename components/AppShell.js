'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { criarClienteNavegador } from '@/lib/supabase/navegador';
import { useToast } from './ToastProvider';
import {
  LogoZ, IconGrid, IconUpload, IconLayers, IconCalendar,
  IconUsers, IconScroll, IconGear, IconMenu, IconBell, IconPlus,
} from './Icons';

const NAV = [
  {
    group: 'Publicação',
    items: [
      { href: '/', label: 'Dashboard', Icon: IconGrid },
      { href: '/agendar', label: 'Agendar post', Icon: IconUpload },
      { href: '/carrossel', label: 'Carrossel em massa', Icon: IconLayers },
      { href: '/calendario', label: 'Calendário', Icon: IconCalendar },
    ],
  },
  {
    group: 'Gestão',
    items: [
      { href: '/contas', label: 'Contas', Icon: IconUsers },
      { href: '/logs', label: 'Logs', Icon: IconScroll },
      { href: '/configuracoes', label: 'Configurações', Icon: IconGear },
    ],
  },
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const mainRef = useRef(null);
  const menuBtnRef = useRef(null);
  const firstRender = useRef(true);

  const close = useCallback(() => setOpen(false), []);

  const [perfil, setPerfil] = useState(null);
  const [orgInfo, setOrgInfo] = useState(null);
  const [criandoOrg, setCriandoOrg] = useState(false);
  const [nomeNovaOrg, setNomeNovaOrg] = useState('');
  const [salvandoOrg, setSalvandoOrg] = useState(false);

  useEffect(() => {
    const sb = criarClienteNavegador();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data: p } = await sb.from('perfis').select('nome, papel').eq('id', user.id).single();
      setPerfil({
        nome: p?.nome || user.email.split('@')[0],
        papel: (p?.papel || 'leitor').toUpperCase(),
        inicial: (p?.nome || user.email)[0].toUpperCase(),
      });
    });

    // Orgs do usuário, pro seletor.
    fetch('/api/org/atual')
      .then((r) => r.json())
      .then((d) => { if (!d.erro) setOrgInfo(d); })
      .catch(() => {});
  }, []);

  async function trocarOrg(orgId) {
    await fetch('/api/org/trocar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ org_id: orgId }),
    });
    // Recarrega pra tudo (dados, telas) refletir a nova org.
    window.location.reload();
  } 

  async function criarOrg(e) {
    e.preventDefault();
    if (nomeNovaOrg.trim().length < 2) return;
    setSalvandoOrg(true);
    try {
      const r = await fetch('/api/org/criar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: nomeNovaOrg }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      // Já entra na org nova: troca pra ela e recarrega.
      await fetch('/api/org/trocar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ org_id: d.org.id }),
      });
      window.location.reload();
    } catch (err) {
      alert(err.message);
      setSalvandoOrg(false);
    }
  }

  // Ao trocar de rota: fecha o menu e leva o foco para o conteúdo.
  // (Sem isso, quem navega por teclado ou leitor de tela ficaria "preso" no menu.)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setOpen(false);
    if (mainRef.current) mainRef.current.focus();
  }, [pathname]);

  // Esc fecha o menu no celular e devolve o foco ao botão que o abriu.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        close();
        if (menuBtnRef.current) menuBtnRef.current.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  const isActive = (href) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  // Login vive em tela cheia: sem sidebar, sem topbar. Só o conteúdo.
  if (pathname === '/login') {
    return <>{children}</>;
  }

  return (
    <>
      <a className="skip" href="#main">Pular para o conteúdo</a>

      <div
        className={`backdrop${open ? ' show' : ''}`}
        onClick={close}
        hidden={!open}
        aria-hidden="true"
      />

      <div className="app">
        <aside className={`sidebar${open ? ' open' : ''}`} id="sidebar">
          <Link className="side-brand" href="/" aria-label="Zenko — início">
            <LogoZ className="mark" />
            <span>
              <span className="word">ZENKO</span>
              <span className="tag">MKT</span>
            </span>
          </Link>

          {orgInfo && (
            <div className="org-select">
              <label htmlFor="org-atual" className="org-label">Organização</label>
              {orgInfo.orgs.length > 1 ? (
                <select
                  id="org-atual"
                  className="org-dropdown"
                  value={orgInfo.atual.id}
                  onChange={(e) => trocarOrg(e.target.value)}
                >
                  {orgInfo.orgs.map((o) => (
                    <option key={o.id} value={o.id}>{o.nome}</option>
                  ))}
                </select>
              ) : (
                <div className="org-single">{orgInfo.atual.nome}</div>
              )}
              <button type="button" className="org-new" onClick={() => setCriandoOrg(true)}>
                + Nova organização
              </button>
            </div>
          )}

          <nav className="side-nav" aria-label="Navegação do painel">
            {NAV.map(({ group, items }) => (
              <div key={group}>
                <p className="side-label">{group}</p>
                {items.map(({ href, label, Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="nav-item"
                    aria-current={isActive(href) ? 'page' : undefined}
                  >
                    <Icon />
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>

          <div className="side-user">
            <span className="avatar" aria-hidden="true">{perfil?.inicial ?? '·'}</span>
            <span className="who">
              <span className="nm">{perfil?.nome ?? 'Carregando…'}</span>
              <span className="rl">{perfil ? `${perfil.papel} · ZENKO` : ''}</span>
            </span>
          </div>
        </aside>

        <div className="content">
          <header className="topbar">
            <button
              type="button"
              ref={menuBtnRef}
              className="menu-btn"
              aria-expanded={open}
              aria-controls="sidebar"
              aria-label={open ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
              onClick={() => setOpen((v) => !v)}
            >
              <IconMenu />
            </button>

            <div className="top-spacer" />

            <Link className="btn btn--primary" href="/agendar">
              <IconPlus />
              <span className="hide-sm">Nova publicação</span>
            </Link>

            <button
              type="button"
              className="icon-btn"
              aria-label="Notificações"
              onClick={() => toast('Você não tem notificações novas por enquanto.')}
            >
              <IconBell />
              <span className="badge-dot" aria-hidden="true" />
            </button>
          </header>

          <main id="main" tabIndex={-1} ref={mainRef}>
            {children}
          </main>
        </div>
      </div>

      {criandoOrg && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="nova-org-titulo"
          onClick={(e) => { if (e.target === e.currentTarget) setCriandoOrg(false); }}>
          <div className="modal-box">
            <h2 id="nova-org-titulo" style={{ marginBottom: 6 }}>Nova organização</h2>
            <p className="card-sub">Crie um espaço separado para outra empresa ou cliente.</p>
            <form onSubmit={criarOrg}>
              <div className="field">
                <label htmlFor="nome-org">Nome da organização</label>
                <input className="input" id="nome-org" autoFocus
                  placeholder="Ex: Padaria do João"
                  value={nomeNovaOrg} onChange={(e) => setNomeNovaOrg(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="button" className="btn btn--ghost"
                  onClick={() => setCriandoOrg(false)} disabled={salvandoOrg}>Cancelar</button>
                <button type="submit" className="btn btn--primary" disabled={salvandoOrg}>
                  {salvandoOrg ? 'Criando…' : 'Criar organização'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
