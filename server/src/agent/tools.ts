/**
 * Agent 可调用的工具集。
 *
 * 三条硬约束（工具描述里也要让模型看见）：
 * 1. 任何「你能 / 不能申请」的结论只能来自 match_policy（内部调用 matcher.evaluate），
 *    模型自己说出的结论一律视为幻觉。
 * 2. 工具执行体只读 data/policies 并调用 domain 纯函数，不发网络请求。
 * 3. 返回值分两路：summary 给模型（短、可读），data 给前端（可渲染，可能较大）。
 */

import { buildCalendar } from '../domain/calendar.js';
import { buildPolicyDetail } from '../domain/detail.js';
import { evaluate, getField } from '../domain/matcher.js';
import { RADAR_SLOTS, scanPolicies } from '../domain/radar.js';
import { searchSemantic } from '../rag/store.js';
import { matchScore } from '../domain/search.js';
import { getPolicy, listAllPolicies } from '../policies/store.js';
import type { Policy, Profile, ProfileField } from '../domain/types.js';
import type { LlmToolSchema } from './llm.js';
import type { ToolCallRecord, ToolResultRecord, VerdictPayload } from './types.js';

export const TOOL_SCHEMAS: LlmToolSchema[] = [
  {
    type: 'function',
    function: {
      name: 'search_policies',
      description:
        '检索政策库（32 份国家级政策）：关键词 + 本地语义双路召回并标注来源。用于回答「有哪些政策可能和我有关」「什么政策讲助学金/推免」。返回政策 id、标题、类别、命中片段与来源分数；拿到 id 后再调 get_policy_detail 或 match_policy。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '检索关键词，中文，如「国家助学金」「推免」「基层就业代偿」' },
          limit: { type: 'number', description: '返回条数，默认 5，最大 10' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_policy_detail',
      description:
        '读取一份政策的完整条件树：并列通道、条件组、每条条件的要求与原文引用、可填字段清单（key / 类型 / 选项）、材料清单、申报时间节点。做判定前必须先调它确认条件；调用 match_policy 时 profile 的键与选项必须来自这里的字段清单。',
      parameters: {
        type: 'object',
        properties: { policyId: { type: 'string', description: '政策 id，来自 search_policies 或用户指定' } },
        required: ['policyId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'match_policy',
      description:
        '用确定性引擎对一份政策逐条判定（不消耗推理自由度，结论可复现）。profile 的键只能用 get_policy_detail 返回的字段 key；select 传选项原文，boolean 传 true/false，数字传数字，不知道的字段不要填。返回逐条结论、缺失字段与下一步。这是唯一允许产出「能申 / 不能申」结论的途径。',
      parameters: {
        type: 'object',
        properties: {
          policyId: { type: 'string', description: '政策 id' },
          profile: {
            type: 'object',
            description: '用户个人情况。键只能是 get_policy_detail 字段清单里的 key，不能自造或照搬其他政策的 key；select 用选项原文，boolean 用 true/false，multiselect 用数组。用户没明确说过的字段不要编，留空即可。',
            additionalProperties: true,
          },
        },
        required: ['policyId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'radar_match',
      description:
        '用 26 项统一画像横向扫描全部 32 份政策，返回分层结果：初筛适合 / 差一点 / 信息不足 / 不符合。用户只说了一句模糊情况、还没锁定具体政策时，先用它摸清范围。',
      parameters: {
        type: 'object',
        properties: {
          slots: {
            type: 'object',
            description:
              '雷达槽位（优先用这个）。可用 key：eduLevel(学历) / grade(年级数字) / enrollYear(入学年份) / schoolType(学校类型) / studyForm(全日制或非全日制) / academicRank(成绩排名前%) / compositeRank(综合排名前%) / excellent(品学兼优) / ethnicity(民族) / nationality(国籍) / age(年龄) / enrollmentStatus(学籍状态) / freshGraduate(是否应届) / graduateYear(毕业年份) / graduatePlan(统招计划) / economicDifficulty(家庭经济困难) / specialGroups(特殊群体) / disabilityLevel(残疾等级) / ruralHukou(农村户籍) / localHukou(本地户籍) / political / honest / lawAbiding / voluntary / militaryService(兵役) / teacherMajor(师范专业)',
            additionalProperties: true,
          },
          profile: { type: 'object', description: '也可以直接传政策字段路径（如 education.level、family.economicDifficulty），工具会自动映射到槽位', additionalProperties: true },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_calendar',
      description:
        '返回申报时间节点（可按政策筛选）。用于回答「什么时候交」「几月份截止」「今年还有哪些节点」。',
      parameters: {
        type: 'object',
        properties: { policyId: { type: 'string', description: '可选，只看某一份政策的时间节点' } },
        required: [],
      },
    },
  },
];

export interface ToolContext {
  /** 用户已经提供的个人情况（跨轮累积） */
  profile: Record<string, unknown>;
}

export interface ToolOutcome {
  record: ToolResultRecord;
  /** match_policy 成功时附带，供前端渲染确定性判定卡片 */
  verdict?: VerdictPayload;
}

function fail(id: string, name: string, message: string, startedAt: number): ToolOutcome {
  return {
    record: { id, name, ok: false, summary: message, error: message, durationMs: Date.now() - startedAt },
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** 把模型传来的字段值收敛到政策字段定义允许的取值；无效值返回 undefined（交给调用方丢弃并提示） */
function normalizeFieldValue(field: ProfileField, value: unknown): unknown {
  switch (field.type) {
    case 'select': {
      const options = field.options ?? [];
      if (typeof value === 'boolean') {
        const label = value ? '是' : '否';
        return options.includes(label) ? label : undefined;
      }
      if (typeof value !== 'string' && typeof value !== 'number') return undefined;
      const text = String(value).trim();
      return options.includes(text) ? text : undefined;
    }
    case 'multiselect': {
      const options = field.options ?? [];
      const values = (Array.isArray(value) ? value : [value])
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter((item) => options.includes(item));
      const unique = [...new Set(values)];
      return unique.length > 0 ? unique : undefined;
    }
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'string') {
        const text = value.trim().toLowerCase();
        if (['true', '是', 'yes', '1'].includes(text)) return true;
        if (['false', '否', 'no', '0'].includes(text)) return false;
      }
      return undefined;
    }
    case 'number': {
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      if (typeof value === 'string' && value.trim() !== '') {
        const num = Number(value.replace(/,/g, '').trim());
        return Number.isFinite(num) ? num : undefined;
      }
      return undefined;
    }
    case 'text': {
      if (typeof value === 'string') return value.trim() || undefined;
      if (typeof value === 'number') return String(value);
      return undefined;
    }
    default:
      return undefined;
  }
}

/**
 * 按政策字段定义清洗 Agent 传来的 profile：
 * 未知键一律丢弃，select 只接受选项原值 —— 防止模型把「家里经济困难」写成 boolean true，
 * 被引擎当成「已认定为家庭经济困难」以外的值而误判为不符合。
 */
function sanitizeProfile(policy: Policy, raw: Record<string, unknown>): { profile: Profile; ignored: string[] } {
  const profile: Profile = {};
  const ignored: string[] = [];
  for (const field of policy.fields) {
    const value = getField(raw, field.key);
    if (value === undefined || value === null || value === '') continue;
    const normalized = normalizeFieldValue(field, value);
    if (normalized === undefined) {
      ignored.push(field.key);
      continue;
    }
    profile[field.key] = normalized;
  }
  return { profile, ignored };
}

/**
 * 政策表单字段路径 → 雷达槽位 key。
 *
 * 两套命名体系并存：政策条件用点路径（education.level），统一画像用扁平槽位（eduLevel）。
 * Agent 从用户描述里抽出来的往往是前者，这里收敛成后者，避免 radar 收到一堆匹配不上的键。
 */
const RADAR_KEY_MAP: Record<string, string> = {
  'education.level': 'eduLevel',
  'student.educationLevel': 'eduLevel',
  'education.stage': 'eduLevel',
  'education.degreeLevel': 'eduLevel',
  'education.grade': 'grade',
  'student.grade': 'grade',
  'child.grade': 'grade',
  'education.enrollYear': 'enrollYear',
  'education.schoolType': 'schoolType',
  'student.schoolType': 'schoolType',
  'school.type': 'schoolType',
  'education.studyMode': 'studyForm',
  'student.studyForm': 'studyForm',
  'academic.rank': 'academicRank',
  'academic.excellent': 'excellent',
  'ethnicity': 'ethnicity',
  'student.nationality': 'nationality',
  'nationality': 'nationality',
  'identity.age': 'age',
  'education.enrollmentStatus': 'enrollmentStatus',
  'student.isEnrolled': 'enrollmentStatus',
  'student.status': 'enrollmentStatus',
  'family.economicDifficulty': 'economicDifficulty',
  'student.familyFinancialDifficulty': 'economicDifficulty',
  'family.povertyRegistration': 'economicDifficulty',
  'family.specialGroupTypes': 'specialGroups',
  'family.isSpecialGroup': 'specialGroups',
  'identity.category': 'specialGroups',
  'disability.level': 'disabilityLevel',
  'disability.hasCertificate': 'disabilityLevel',
  'student.lawAbiding': 'lawAbiding',
  'politics.lawAbiding': 'lawAbiding',
  'politics.loveSocialistCountry': 'political',
  'application.voluntary': 'voluntary',
  'application.truthful': 'voluntary',
  'militaryService': 'militaryService',
  'teacherMajor': 'teacherMajor',
};

const RADAR_KEYS = new Set(RADAR_SLOTS.map((slot) => slot.key));
const RADAR_KIND = new Map(RADAR_SLOTS.map((slot) => [slot.key, slot.kind] as const));

/** 数字槽位把「大二」「第 2 年」这类说法收敛成 2；其余原样返回 */
function normalizeSlotValue(key: string, value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (RADAR_KIND.get(key) !== 'number') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const digits = value.match(/\d+/);
  return digits ? Number(digits[0]) : undefined;
}

function toRadarSlots(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [rawKey, rawValue] of Object.entries(input)) {
    const key = RADAR_KEY_MAP[rawKey] ?? (RADAR_KEYS.has(rawKey) ? rawKey : undefined);
    if (!key) continue;
    const value = normalizeSlotValue(key, rawValue);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** 把政策切成「打分用文本」：标题 + 类别 + 章节标题与开头 + 材料名，避免每份都扫十万字原文 */
function scorePolicy(policy: Policy, query: string): number {
  const head = `${policy.title} ${policy.category} ${policy.issuer} ${policy.year}`;
  const sections = policy.sections.map((s) => `${s.heading} ${s.text.slice(0, 160)}`).join(' ');
  const materials = policy.materials.map((m) => m.name).join(' ');
  return Math.max(
    matchScore(query, head, 'field'),
    matchScore(query, sections),
    Math.round(matchScore(query, materials) * 0.8),
  );
}

function snippetOf(policy: Policy, query: string): { text: string; ref: string } {
  for (const section of policy.sections) {
    const score = matchScore(query, `${section.heading} ${section.text}`);
    if (score > 0) {
      const text = section.text.replace(/\s+/g, ' ').trim();
      return { text: text.length > 90 ? `${text.slice(0, 90)}…` : text, ref: section.heading };
    }
  }
  return { text: '', ref: '' };
}

type SearchSource = 'keyword' | 'semantic';

interface PolicySearchHit {
  policy: Policy;
  /** 综合分（0~100），关键词与语义两路取高者 */
  score: number;
  snippet: string;
  /** 命中片段出处：章节标题 / 条件组名 / 「材料清单」 */
  ref: string;
  kind: 'section' | 'group' | 'material';
  /** 命中的检索通道：关键词、语义，或两者都命中 */
  sources: SearchSource[];
  keywordScore?: number;
  semanticScore?: number;
}

function searchPolicies(query: string, limit: number): PolicySearchHit[] {
  return listAllPolicies()
    .map((policy) => ({ policy, score: scorePolicy(policy, query), snippet: '' }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => {
      const located = snippetOf(item.policy, query);
      return {
        ...item,
        snippet: located.text,
        ref: located.ref,
        kind: 'section' as const,
        sources: ['keyword'] as SearchSource[],
        keywordScore: item.score,
      };
    });
}

/**
 * 语义检索：给关键词检索补上「口语化问法」这一路。
 *
 * 索引缺失、模型没下载、embedding 报错时一律返回空数组，
 * 由调用方降级成纯关键词检索 —— AI 不可用不能影响检索可用。
 */
async function searchPoliciesSemantic(
  query: string,
  limit: number,
): Promise<PolicySearchHit[]> {
  let hits: Awaited<ReturnType<typeof searchSemantic>>;
  try {
    hits = await searchSemantic(query, limit * 2);
  } catch {
    return [];
  }
  const best = new Map<string, PolicySearchHit>();
  for (const hit of hits) {
    // 阈值过滤：实测 bge-small-zh 上，相关查询相似度 0.57~0.70、
    // 完全无关的查询也有 0.36~0.42 的基线，所以 0.5 是本语料的安全分界。
    // 不设阈值会出现「量子引力补贴」命中「三支一扶」这种离谱结果。
    if (hit.score < 0.5) continue;
    const policy = getPolicy(hit.chunk.policyId);
    if (!policy) continue;
    const score = Math.round(hit.score * 100);
    const prev = best.get(policy.id);
    if (!prev || score > prev.score) {
      // 块文本形如「政策名｜出处：正文」，卡片上单独展示出处，片段只保留正文
      const prefix = `${policy.title}｜`;
      const body = (hit.chunk.text.startsWith(prefix) ? hit.chunk.text.slice(prefix.length) : hit.chunk.text).replace(/\s+/g, ' ').trim();
      best.set(policy.id, {
        policy,
        score,
        snippet: body.length > 90 ? `${body.slice(0, 90)}…` : body,
        ref: hit.chunk.ref,
        kind: hit.chunk.kind,
        sources: ['semantic'],
        semanticScore: score,
      });
    }
  }
  return [...best.values()].slice(0, limit);
}

/** 合并两路检索结果：同一份政策保留两路来源与各自分数，综合分取高者，再按综合分取前 limit 条 */
function mergeHits(
  keywordHits: PolicySearchHit[],
  semanticHits: PolicySearchHit[],
  limit: number,
): PolicySearchHit[] {
  const merged = new Map<string, PolicySearchHit>();
  for (const item of [...semanticHits, ...keywordHits]) {
    const prev = merged.get(item.policy.id);
    if (!prev) {
      merged.set(item.policy.id, { ...item, sources: [...item.sources] });
      continue;
    }
    const better = item.score > prev.score ? item : prev;
    merged.set(item.policy.id, {
      ...better,
      sources: [...new Set([...prev.sources, ...item.sources])],
      keywordScore: prev.keywordScore ?? item.keywordScore,
      semanticScore: prev.semanticScore ?? item.semanticScore,
      snippet: better.snippet || prev.snippet || item.snippet,
      ref: better.ref || prev.ref || item.ref,
    });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

function summarizeDetail(policy: Policy): string {
  const detail = buildPolicyDetail(policy);
  const lines: string[] = [`《${policy.title}》（${policy.category} · ${policy.issuer} · ${policy.year}）`];
  lines.push(`条件组 ${detail.groupViews.length} 个，材料 ${detail.materials.length} 项，时间节点 ${detail.deadlines.length} 条。`);
  if (detail.channelViews.length > 0) {
    lines.push(`并列通道：${detail.channelViews.map((c) => c.name).join(' / ')}（满足任一即可）。`);
  }
  if (policy.fields.length > 0) {
    lines.push('可填字段（match_policy.profile 的 key 只能用这些，选项必须用原文）：');
    for (const field of policy.fields) {
      const kind = field.type === 'select'
        ? `单选：${(field.options ?? []).join(' / ')}`
        : field.type === 'multiselect'
          ? `多选：${(field.options ?? []).join(' / ')}`
          : field.type === 'boolean'
            ? '布尔值 true/false'
            : field.type === 'number'
              ? '数字'
              : '文本';
      lines.push(`- ${field.key}（${field.label}）：${kind}`);
    }
  }
  for (const group of detail.groupViews.slice(0, 6)) {
    const labels = group.conditions.slice(0, 6).map((c) => c.label).join('；');
    lines.push(`· ${group.name}（${group.logic === 'any' ? '满足任一' : '全部满足'}）：${labels}`);
  }
  if (detail.alertNotes.length > 0) lines.push(`注意：${detail.alertNotes.slice(0, 3).join('；')}`);
  return lines.join('\n');
}

export async function runTool(call: ToolCallRecord, ctx: ToolContext): Promise<ToolOutcome> {
  const startedAt = Date.now();
  const args = call.args;
  try {
    switch (call.name) {
      case 'search_policies': {
        const query = typeof args.query === 'string' ? args.query.trim() : '';
        if (!query) return fail(call.id, call.name, '缺少检索关键词 query', startedAt);
        const limit = Math.min(Math.max(Number(args.limit) || 5, 1), 10);
        const keywordHits = searchPolicies(query, limit);
        const semanticHits = await searchPoliciesSemantic(query, limit);
        const hits = mergeHits(keywordHits, semanticHits, limit);
        if (hits.length === 0) {
          return {
            record: {
              id: call.id,
              name: call.name,
              ok: true,
              summary: `「${query}」没有命中任何政策。可以换更口语的关键词（如「助学贷款」「勤工助学」「保研」）。`,
              durationMs: Date.now() - startedAt,
            },
          };
        }
        const sourceLabel = (h: PolicySearchHit): string =>
          h.sources.includes('keyword') && h.sources.includes('semantic')
            ? '关键词+语义'
            : h.sources.includes('semantic')
              ? '语义'
              : '关键词';
        const lines = hits.map(
          (h) => `- ${h.policy.title}（id: ${h.policy.id}，${h.policy.category}，来源：${sourceLabel(h)}，分 ${h.score}）`,
        );
        return {
          record: {
            id: call.id,
            name: call.name,
            ok: true,
            summary: `命中 ${hits.length} 份政策：\n${lines.join('\n')}`,
            data: {
              hits: hits.map((h) => ({
                id: h.policy.id,
                title: h.policy.title,
                category: h.policy.category,
                issuer: h.policy.issuer,
                year: h.policy.year,
                score: h.score,
                snippet: h.snippet,
                ref: h.ref,
                kind: h.kind,
                sources: h.sources,
                keywordScore: h.keywordScore,
                semanticScore: h.semanticScore,
              })),
            },
            durationMs: Date.now() - startedAt,
          },
        };
      }

      case 'get_policy_detail': {
        const policyId = typeof args.policyId === 'string' ? args.policyId : '';
        const policy = policyId ? getPolicy(policyId) : null;
        if (!policy) return fail(call.id, call.name, `政策 ${policyId || '(空)'} 不存在`, startedAt);
        const detail = buildPolicyDetail(policy);
        return {
          record: {
            id: call.id,
            name: call.name,
            ok: true,
            summary: summarizeDetail(policy),
            data: {
              id: policy.id,
              title: policy.title,
              category: policy.category,
              channels: detail.channelViews.map((c) => ({ id: c.id, name: c.name, description: c.description })),
              groups: detail.groupViews.map((g) => ({
                name: g.name,
                logic: g.logic,
                conditions: g.conditions.map((c) => ({
                  label: c.label,
                  requirement: c.requirement,
                  quote: c.quote,
                  required: c.required,
                })),
              })),
              materials: detail.materials.map((m) => ({ name: m.name, required: m.required })),
              deadlines: detail.deadlines.map((d) => d.label),
              alertNotes: detail.alertNotes,
            },
            durationMs: Date.now() - startedAt,
          },
        };
      }

      case 'match_policy': {
        const policyId = typeof args.policyId === 'string' ? args.policyId : '';
        const policy = policyId ? getPolicy(policyId) : null;
        if (!policy) return fail(call.id, call.name, `政策 ${policyId || '(空)'} 不存在`, startedAt);
        const raw = { ...ctx.profile, ...asRecord(args.profile) };
        if (Object.keys(raw).length === 0) {
          return fail(call.id, call.name, '还没有任何个人情况，先向用户追问关键字段再判定', startedAt);
        }
        const { profile, ignored } = sanitizeProfile(policy, raw);
        if (Object.keys(profile).length === 0) {
          return fail(
            call.id,
            call.name,
            `没有识别到该政策可用的字段${ignored.length > 0 ? `（已忽略不符合字段定义的输入：${ignored.join('、')}）` : ''}。请先调 get_policy_detail，按字段清单的 key 与选项原值重新填写。`,
            startedAt,
          );
        }
        const result = evaluate(policy, profile);
        const missing = result.conditions.filter((c) => c.verdict === 'unknown').map((c) => c.label);
        const failed = result.conditions.filter((c) => c.verdict === 'fail');
        const verdict: VerdictPayload = {
          policyId: policy.id,
          policyTitle: policy.title,
          overall: result.overall,
          headline: result.headline,
          summary: result.summary,
          missingFields: missing,
          result,
        };
        const lines: string[] = [`《${policy.title}》判定结论：${result.headline}`];
        lines.push(`通过 ${result.summary.pass} 条，不满足 ${result.summary.fail} 条，待补充 ${result.summary.unknown} 条。`);
        for (const item of failed.slice(0, 5)) {
          lines.push(`· 不满足：${item.label}${item.gap ? `（${item.gap}）` : ''}`);
        }
        if (missing.length > 0) lines.push(`· 待补充：${missing.slice(0, 8).join('、')}`);
        if (ignored.length > 0) {
          lines.push(`· 字段提示：${ignored.join('、')} 的值不符合该政策字段定义，已忽略并按待补充处理。`);
        }
        return {
          record: {
            id: call.id,
            name: call.name,
            ok: true,
            summary: lines.join('\n'),
            data: verdict,
            durationMs: Date.now() - startedAt,
          },
          verdict,
        };
      }

      case 'radar_match': {
        const merged = { ...ctx.profile, ...asRecord(args.profile), ...asRecord(args.slots) };
        const slots = toRadarSlots(merged);
        const result = scanPolicies(listAllPolicies(), slots);
        const { summary } = result;
        const eligible = result.items.filter((i) => i.status === 'eligible');
        const lines: string[] = [
          `扫描 ${summary.policies} 份政策：初筛适合 ${summary.eligible} 份，差一点 ${summary.near} 份，信息不足 ${summary.incomplete} 份，不符合 ${summary.ineligible} 份。`,
        ];
        if (eligible.length > 0) lines.push(`初筛适合：${eligible.slice(0, 6).map((i) => i.title).join('、')}`);
        if (result.suggestions.length > 0) {
          lines.push(`先补这些信息最划算：${result.suggestions.slice(0, 3).map((s) => s.slot.label).join('、')}`);
        }
        return {
          record: {
            id: call.id,
            name: call.name,
            ok: true,
            summary: lines.join('\n'),
            data: {
              summary,
              items: result.items.slice(0, 12).map((i) => ({
                id: i.policyId,
                title: i.title,
                status: i.status,
                pass: i.pass,
                fail: i.fail,
                unknown: i.unknown,
                blockers: i.blockers,
              })),
            },
            durationMs: Date.now() - startedAt,
          },
        };
      }

      case 'get_calendar': {
        const policyId = typeof args.policyId === 'string' ? args.policyId.trim() : '';
        const policies = policyId ? [getPolicy(policyId)].filter((p): p is Policy => p !== null) : listAllPolicies();
        if (policies.length === 0) return fail(call.id, call.name, `政策 ${policyId} 不存在`, startedAt);
        const calendar = buildCalendar(policies);
        const lines = calendar.months.map((m) => `${m.month} 月：${m.events.map((e) => e.label).slice(0, 4).join('、')}`);
        return {
          record: {
            id: call.id,
            name: call.name,
            ok: true,
            summary: `共 ${calendar.stats.totalEvents} 个时间节点，覆盖 ${calendar.stats.monthsCovered} 个月。\n${lines.slice(0, 8).join('\n')}`,
            data: {
              stats: calendar.stats,
              months: calendar.months.slice(0, 12).map((m) => ({ month: m.month, events: m.events.map((e) => e.label) })),
              semester: calendar.semester.map((e) => e.label),
              process: calendar.process.map((e) => e.label),
            },
            durationMs: Date.now() - startedAt,
          },
        };
      }

      default:
        return fail(call.id, call.name, `未知工具 ${call.name}`, startedAt);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(call.id, call.name, `工具执行失败：${message}`, startedAt);
  }
}

/** 工具名白名单：模型返回未定义的工具名时直接拒绝，避免误执行 */
export const TOOL_NAMES = new Set(TOOL_SCHEMAS.map((t) => t.function.name));
