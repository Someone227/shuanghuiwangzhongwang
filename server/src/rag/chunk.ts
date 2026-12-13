/**
 * 政策语料切块。
 *
 * 切块策略（面向「用户用一句话问政策」的检索场景）：
 * - 每个原文段落一块：heading + 正文，保留段落引用，回答时能回到原文；
 * - 每个条件组一块：把「二年级以上 / 家庭经济困难」这类判定口径单独成块，
 *   用户问「我大二能申吗」时命中率比整篇原文高；
 * - 每份政策的材料清单一块：用户常问「要交什么材料」。
 *
 * 一块只属于一份政策，检索结果可以直接反查 policyId，不需要二次对齐。
 */

import type { Policy } from '../domain/types.js';

export interface RagChunk {
  id: string;
  policyId: string;
  policyTitle: string;
  kind: 'section' | 'group' | 'material';
  /** 段标题 / 条件组名 / 「材料清单」，展示用 */
  ref: string;
  /** 进 embedding 的完整文本（带政策名，避免脱离上下文后语义漂移） */
  text: string;
}

const MAX_SECTION_CHARS = 600;

function clamp(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

export function buildChunks(policies: Policy[]): RagChunk[] {
  const chunks: RagChunk[] = [];
  for (const policy of policies) {
    for (const section of policy.sections) {
      const body = clamp(section.text, MAX_SECTION_CHARS);
      if (!body) continue;
      chunks.push({
        id: `${policy.id}#s-${section.id}`,
        policyId: policy.id,
        policyTitle: policy.title,
        kind: 'section',
        ref: section.heading,
        text: `${policy.title}｜${section.heading}：${body}`,
      });
    }

    for (const group of policy.conditions ?? []) {
      const conditions = group.conditions
        .map((condition) => `${condition.label}${condition.quote ? `（原文：${clamp(condition.quote, 120)}）` : ''}`)
        .join('；');
      if (!conditions) continue;
      chunks.push({
        id: `${policy.id}#g-${group.id}`,
        policyId: policy.id,
        policyTitle: policy.title,
        kind: 'group',
        ref: group.name,
        text: `${policy.title}｜判定条件 · ${group.name}：${conditions}`,
      });
    }

    if (policy.materials.length > 0) {
      const materials = policy.materials.map((item) => `${item.name}${item.required ? '（必交）' : '（选交）'}`).join('、');
      chunks.push({
        id: `${policy.id}#m-materials`,
        policyId: policy.id,
        policyTitle: policy.title,
        kind: 'material',
        ref: '材料清单',
        text: `${policy.title}｜申请材料：${materials}`,
      });
    }
  }
  return chunks;
}
