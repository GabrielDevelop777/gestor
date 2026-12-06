import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const authUi = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const baseSql = await readFile(new URL('../supabase/migrations/001_operacional.sql', import.meta.url), 'utf8');
const accessSql = await readFile(new URL('../supabase/migrations/002_access_requests.sql', import.meta.url), 'utf8');
const mfaSql = await readFile(new URL('../supabase/migrations/003_require_totp_for_data.sql', import.meta.url), 'utf8');

test('cadastro solicita aprovação e não escolhe uma função privilegiada', () => {
  assert.match(authUi, /auth\.signUp\(/);
  assert.match(authUi, /access_request:\s*true/);
  assert.match(accessSql, /'colaborador'/);
  assert.match(accessSql, /public\.is_manager\(\)/);
  assert.match(accessSql, /request\.unit_id <> public\.my_unit\(\)/);
});

test('aprovar e recusar solicitações exigem encarregado da unidade e AAL2', () => {
  for (const fn of ['approve_access_request', 'reject_access_request']) {
    const start = mfaSql.indexOf(`function public.${fn}`);
    assert.notEqual(start, -1, `${fn} existe`);
    const body = mfaSql.slice(start, mfaSql.indexOf('$$;', start) + 3);
    assert.match(body, /public\.has_mfa\(\)/);
    assert.match(body, /public\.is_manager\(\)/);
    assert.match(body, /request\.unit_id <> public\.my_unit\(\)/);
  }
});

test('políticas de dados e arquivos exigem sessão TOTP AAL2', () => {
  assert.match(mfaSql, /auth\.jwt\(\)\s*->>\s*'aal'\s*=\s*'aal2'/);
  for (const policy of ['records_read', 'records_insert', 'records_update', 'records_delete', 'audit_read', 'evidence_read', 'evidence_insert', 'evidence_delete']) {
    const start = mfaSql.indexOf(`create policy ${policy}`);
    assert.notEqual(start, -1, `${policy} existe`);
    const statement = mfaSql.slice(start, mfaSql.indexOf(';', start));
    assert.match(statement, /public\.has_mfa\(\)/, `${policy} exige AAL2`);
  }
  assert.match(baseSql, /create policy own_profile on public\.profiles for select to authenticated using\(id=auth\.uid\(\)\)/);
});

test('acesso à nuvem limita a persistência do token à sessão da aba', async () => {
  const storage = await readFile(new URL('../src/storage.ts', import.meta.url), 'utf8');
  assert.match(storage, /storage:\s*window\.sessionStorage/);
});
