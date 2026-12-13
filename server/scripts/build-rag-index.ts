/**
 * 构建 RAG 索引：政策原文 → 切块 → 本地 embedding → data/rag/index.json。
 *
 * 用法（在仓库根目录）：
 *   node server/node_modules/tsx/dist/cli.mjs server/scripts/build-rag-index.ts
 * 或：
 *   pnpm --filter server exec tsx scripts/build-rag-index.ts
 *
 * 首次运行会下载 bge-small-zh-v1.5（约 40MB 量化模型）到 data/rag/models。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { listAllPolicies } from '../src/policies/store.js';
import { buildChunks } from '../src/rag/chunk.js';
import { EMBEDDING_MODEL, embedTexts } from '../src/rag/embed.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(HERE, '..', '..', 'data', 'rag');
const OUT_FILE = path.join(OUT_DIR, 'index.json');

const BATCH = 16;

async function main(): Promise<void> {
  const startedAt = Date.now();
  const policies = listAllPolicies();
  const chunks = buildChunks(policies);
  console.log(`[rag] 政策 ${policies.length} 份，切块 ${chunks.length} 块`);

  const entries: Array<{ chunk: (typeof chunks)[number]; vector: number[] }> = [];
  for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH);
    const vectors = await embedTexts(batch.map((chunk) => chunk.text));
    batch.forEach((chunk, index) => {
      const vector = Array.from(vectors[index]).map((value) => Number(value.toFixed(5)));
      entries.push({ chunk, vector });
    });
    const progress = Math.min(i + BATCH, chunks.length);
    process.stdout.write(`\r[rag] 编码 ${progress}/${chunks.length}`);
  }
  process.stdout.write('\n');

  const dims = entries[0]?.vector.length ?? 0;
  const payload = {
    version: 1,
    model: EMBEDDING_MODEL,
    dims,
    builtAt: new Date().toISOString(),
    chunks: entries.map((entry) => ({ ...entry.chunk, vector: entry.vector })),
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload), 'utf8');
  const sizeKb = Math.round(fs.statSync(OUT_FILE).size / 1024);
  console.log(`[rag] 已写入 ${OUT_FILE}（${entries.length} 块 / ${dims} 维 / ${sizeKb} KB / ${Date.now() - startedAt}ms）`);
}

main().catch((error: unknown) => {
  console.error('[rag] 构建失败：', error);
  process.exit(1);
});
