/**
 * 检索层：加载预计算索引，对 query 做余弦检索。
 *
 * 索引随仓库提交（data/rag/index.json），演示时不需要现场编码 380 块语料；
 * 只有 query 需要现场编码一次（约 30ms）。
 * 索引文件缺失或模型不可用时返回空数组 —— 调用方据此降级到关键词检索，
 * 保证「AI 不可用，判定仍可用」。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { RagChunk } from './chunk.js';
import { EMBEDDING_MODEL, embedTexts } from './embed.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INDEX_FILE = path.resolve(HERE, '..', '..', '..', 'data', 'rag', 'index.json');

export interface RagIndexEntry extends RagChunk {
  /** 归一化向量；用普通数组存 JSON，保留 5 位小数 */
  vector: number[];
}

export interface RagIndex {
  version: number;
  model: string;
  dims: number;
  builtAt: string;
  chunks: RagIndexEntry[];
}

export interface RagHit {
  chunk: Omit<RagIndexEntry, 'vector'>;
  score: number;
}

let cache: RagIndex | null = null;
let loadFailed = false;

export function loadIndex(): RagIndex | null {
  if (cache) return cache;
  if (loadFailed) return null;
  try {
    const raw = fs.readFileSync(INDEX_FILE, 'utf8');
    const parsed = JSON.parse(raw) as RagIndex;
    if (!Array.isArray(parsed.chunks) || parsed.chunks.length === 0) {
      loadFailed = true;
      return null;
    }
    cache = parsed;
    return cache;
  } catch {
    loadFailed = true;
    return null;
  }
}

function dot(a: Float32Array, b: number[]): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) sum += a[i] * b[i];
  return sum;
}

/** 语义检索：返回 top-k，分数为余弦相似度（向量已归一化） */
export async function searchSemantic(query: string, limit = 6): Promise<RagHit[]> {
  const index = loadIndex();
  if (!index) return [];
  const [vector] = await embedTexts([query]);
  if (!vector) return [];
  return index.chunks
    .map((chunk) => ({ chunk: { ...chunk, vector: undefined } as unknown as Omit<RagIndexEntry, 'vector'>, score: dot(vector, chunk.vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(limit, 12)));
}

/** 索引摘要：给状态接口和文档用 */
export function indexSummary(): { ready: boolean; chunks: number; dims: number; model: string; builtAt?: string } {
  const index = loadIndex();
  if (!index) return { ready: false, chunks: 0, dims: 0, model: EMBEDDING_MODEL };
  return { ready: true, chunks: index.chunks.length, dims: index.dims, model: index.model, builtAt: index.builtAt };
}
