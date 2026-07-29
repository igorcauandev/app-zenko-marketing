import { NextResponse } from 'next/server';
import { orgAtual } from '@/lib/org';

export const runtime = 'nodejs';

/** GET /api/org/atual → { org_id, org, orgs } para o seletor da sidebar. */
export async function GET() {
  const org = await orgAtual();
  if (!org) return NextResponse.json({ erro: 'Sem organização.' }, { status: 404 });
  return NextResponse.json({
    atual: { id: org.org_id, nome: org.org.nome, papel: org.papel },
    orgs: org.orgs,
  });
}