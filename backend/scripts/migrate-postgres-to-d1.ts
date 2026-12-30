import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { Client } from 'pg';

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID;
const DATABASE_ID =
  process.env.CLOUDFLARE_D1_DATABASE_ID ||
  process.env.CLOUDFLARE_DATABASE_ID ||
  'ac1df7cb-d58e-4be5-921c-3f2e7397827f';
const D1_TOKEN = process.env.CLOUDFLARE_D1_TOKEN || process.env.CLOUDFLARE_API_TOKEN;
const PG_URL = process.env.DATABASE_URL;

async function queryD1(sql: string, params: unknown[] = []) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${D1_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql, params }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok || !data?.success) {
    throw new Error(`D1 query failed: ${JSON.stringify(data?.errors || data)}`);
  }
  return data.result;
}

function toSqliteValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val) || typeof val === 'object') return JSON.stringify(val);
  return val;
}

async function main() {
  if (!ACCOUNT_ID || !D1_TOKEN) {
    throw new Error('Missing CLOUDFLARE_ACCOUNT_ID (or R2_ACCOUNT_ID) and CLOUDFLARE_D1_TOKEN in backend/.env');
  }
  if (!PG_URL || !PG_URL.startsWith('postgres')) {
    throw new Error('Missing Neon PostgreSQL DATABASE_URL in backend/.env');
  }

  console.log(`[migrate-d1] Applying schema to Cloudflare D1 (${DATABASE_ID})...`);
  const ddl = fs.readFileSync(path.join(__dirname, '../prisma/d1-init.sql'), 'utf8');
  const statements = ddl
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('--'));

  for (const stmt of statements) {
    const safeStmt = stmt.replace(/^CREATE TABLE "/, 'CREATE TABLE IF NOT EXISTS "')
      .replace(/^CREATE UNIQUE INDEX "/, 'CREATE UNIQUE INDEX IF NOT EXISTS "')
      .replace(/^CREATE INDEX "/, 'CREATE INDEX IF NOT EXISTS "');
    await queryD1(safeStmt);
  }
  console.log(`[migrate-d1] Applied ${statements.length} DDL statements.`);

  const pg = new Client({ connectionString: PG_URL });
  await pg.connect();

  const tablesRes = await pg.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename != '_prisma_migrations' ORDER BY tablename`
  );

  await queryD1('PRAGMA foreign_keys = OFF;');

  let totalRows = 0;
  for (const { tablename } of tablesRes.rows) {
    const { rows } = await pg.query(`SELECT * FROM "${tablename}"`);
    if (rows.length === 0) continue;

    const cols = Object.keys(rows[0]);
    const colList = cols.map((c) => `"${c}"`).join(', ');
    const placeholders = cols.map(() => '?').join(', ');
    const insertSql = `INSERT OR REPLACE INTO "${tablename}" (${colList}) VALUES (${placeholders});`;

    for (const row of rows) {
      const params = cols.map((c) => toSqliteValue(row[c]));
      await queryD1(insertSql, params);
    }

    totalRows += rows.length;
    console.log(`[migrate-d1] Migrated ${rows.length} rows -> ${tablename}`);
  }

  await queryD1('PRAGMA foreign_keys = ON;');
  await pg.end();
  console.log(`[migrate-d1] Done! Migrated ${totalRows} total rows to D1 (${DATABASE_ID}).`);
}

main().catch((err) => {
  console.error('[migrate-d1] Failed:', err);
  process.exit(1);
});
