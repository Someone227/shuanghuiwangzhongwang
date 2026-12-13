/**
 * 本地 embedding（transformers.js + bge-small-zh-v1.5，int8 量化）。
 *
 * 为什么坚持本地：
 * 1. 零调用费用 —— 检索不走任何 API，评委复现时不烧 Key；
 * 2. 离线可用 —— 模型缓存进 data/rag/models（gitignore），首次联网下载后断网也能检索；
 * 3. 可控 —— 检索链路的每一环都在自己机器上，不依赖第三方额度。
 *
 * 动态 import：服务启动时不必加载 40MB 的推理库，只有第一次检索才初始化。
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.resolve(HERE, '..', '..', '..', 'data', 'rag', 'models');

export const EMBEDDING_MODEL = 'Xenova/bge-small-zh-v1.5';

type Extractor = (
  texts: string[],
  options: { pooling: 'mean'; normalize: boolean },
) => Promise<{ dims: number[]; data: Float32Array }>;

let extractorPromise: Promise<Extractor> | null = null;

async function getExtractor(): Promise<Extractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const mod = await import('@huggingface/transformers');
      mod.env.cacheDir = MODELS_DIR;
      mod.env.allowLocalModels = false;
      const pipe = await mod.pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: 'q8' });
      return pipe as unknown as Extractor;
    })().catch((error: unknown) => {
      // 初始化失败（模型缺失 / 离线）时清空缓存，下次调用可以重试
      extractorPromise = null;
      throw error;
    });
  }
  return extractorPromise;
}

/** 批量编码：返回与输入等长的归一化向量（余弦相似度直接点积） */
export async function embedTexts(texts: string[]): Promise<Float32Array[]> {
  if (texts.length === 0) return [];
  const extractor = await getExtractor();
  const output = await extractor(texts, { pooling: 'mean', normalize: true });
  const dims = output.dims ?? [];
  const dim = dims[dims.length - 1] ?? 0;
  const data = output.data;
  if (!dim || !data) throw new Error('embedding 输出为空');
  const vectors: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 1) {
    vectors.push(data.slice(i * dim, (i + 1) * dim));
  }
  return vectors;
}
