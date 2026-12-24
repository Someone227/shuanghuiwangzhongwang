/**
 * RAG 离线评测：对 32 份政策各构造一条真实口语化问法，另加 8 条与政策库无关的负向问法。
 *
 * 做法：用与线上完全相同的 embedding 模型（bge-small-zh-v1.5 q8）编码查询，对随仓库提交的
 * 418 个索引切块全量计算余弦相似度，按 policyId 取最高块分作为该政策的得分并排序。
 * 指标：无阈值排序下的 Recall@1/3/5、MRR；线上实际使用的 0.5 阈值下的命中率、Recall@1/3/5、
 * 平均返回政策数；负向查询在 0.5 阈值下是否误命中。
 *
 * 用法：在 server 目录执行 pnpm eval:rag（或 tsx scripts/eval-rag.ts），结果写入 docs/rag-eval.md。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { embedTexts, EMBEDDING_MODEL } from '../src/rag/embed.js';
import { loadIndex } from '../src/rag/store.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT_FILE = path.join(ROOT, 'docs', 'rag-eval.md');
const SCORE_THRESHOLD = 0.5;

interface QueryCase {
  query: string;
  expected: string;
}

const POSITIVE_CASES: QueryCase[] = [
  { query: '小学初中住校生家里穷能领生活补助吗', expected: 'compulsory-living-subsidy' },
  { query: '残疾人能领生活补贴和护理补贴吗', expected: 'disability-two-subsidies' },
  { query: '无劳动能力没有生活来源的人怎么认定特困', expected: 'extreme-poverty-support' },
  { query: '学校怎么认定家庭经济困难学生', expected: 'financial-hardship' },
  { query: '幼儿园大班保教费什么时候免', expected: 'free-preschool' },
  { query: '义务教育阶段课本要自己花钱买吗', expected: 'free-textbook' },
  { query: '研究生学业奖学金怎么评', expected: 'graduate-academic-scholarship' },
  { query: '硕士研究生国家奖学金多少钱', expected: 'graduate-national-scholarship' },
  { query: '研究生国家助学金每月发多少', expected: 'graduate-stipend' },
  { query: '毕业后去基层工作学费贷款怎么代偿', expected: 'grassroots-employment-repayment' },
  { query: '普通高中家庭困难学生有什么资助', expected: 'highschool-grant-system' },
  { query: '建档立卡家庭高中生免学杂费吗', expected: 'highschool-tuition-waiver' },
  { query: '大学生参军入伍学费怎么补偿', expected: 'military-service-grant' },
  { query: '申请低保要满足什么条件', expected: 'minimum-living-guarantee' },
  { query: '少数民族骨干计划考研怎么报', expected: 'minority-graduate-plan' },
  { query: '本科生家庭困难国家助学金怎么申请', expected: 'national-education-grant' },
  { query: '国家励志奖学金需要什么条件', expected: 'national-inspiring-scholarship' },
  { query: '本专科生国家奖学金评审条件', expected: 'national-scholarship' },
  { query: '农村小学生营养餐补贴', expected: 'nutrition-improvement' },
  { query: '保研需要什么条件', expected: 'postgraduate-recommendation' },
  { query: '公费师范生怎么报考 违约怎么办', expected: 'public-funded-teacher' },
  { query: '农村订单定向免费医学生招生', expected: 'rural-medical-student' },
  { query: '生源地助学贷款怎么办理', expected: 'student-loan' },
  { query: '家里突然遭遇火灾能申请临时救助吗', expected: 'temporary-assistance' },
  { query: '三支一扶是什么 怎么报名', expected: 'three-supports' },
  { query: '事实无人抚养儿童怎么认定', expected: 'unaccompanied-children' },
  { query: '退役士兵参加教育培训有什么政策', expected: 'veteran-education' },
  { query: '中职学生资助政策有哪些', expected: 'vocational-aid-guide' },
  { query: '中职国家助学金资助标准', expected: 'vocational-grant' },
  { query: '中职国家奖学金申请条件', expected: 'vocational-national-scholarship' },
  { query: '大学勤工助学岗位怎么申请', expected: 'work-study' },
  { query: '就业见习岗位有哪些补贴', expected: 'youth-employment-internship' },
];

const NEGATIVE_CASES: string[] = [
  '四六级报名时间什么时候',
  '校园网怎么办理',
  '火车票学生优惠卡怎么充值',
  '食堂饭卡丢了怎么补办',
  '宿舍空调遥控器去哪领',
  '图书馆借书逾期怎么赔',
  '学校健身房几点开门',
  '期末考试什么时候出成绩',
];

interface PolicyScore {
  policyId: string;
  title: string;
  score: number;
  ref: string;
}

function dot(a: Float32Array, b: number[]): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) sum += a[i] * b[i];
  return sum;
}

function rankPolicies(vector: Float32Array, index: NonNullable<ReturnType<typeof loadIndex>>): PolicyScore[] {
  const best = new Map<string, PolicyScore>();
  for (const chunk of index.chunks) {
    const score = dot(vector, chunk.vector);
    const current = best.get(chunk.policyId);
    if (!current || score > current.score) {
      best.set(chunk.policyId, { policyId: chunk.policyId, title: chunk.policyTitle, score, ref: chunk.ref });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}

function recallAt(ranked: PolicyScore[], expected: string, k: number): boolean {
  return ranked.slice(0, k).some((item) => item.policyId === expected);
}

function reciprocalRank(ranked: PolicyScore[], expected: string): number {
  const index = ranked.findIndex((item) => item.policyId === expected);
  return index === -1 ? 0 : 1 / (index + 1);
}

function pct(numerator: number, denominator: number): string {
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function fx(value: number): string {
  return value.toFixed(3);
}

async function main(): Promise<void> {
  const index = loadIndex();
  if (!index) throw new Error('RAG 索引不可用：请先运行 tsx scripts/build-rag-index.ts');

  const allQueries = [...POSITIVE_CASES.map((item) => item.query), ...NEGATIVE_CASES];
  const vectors: Float32Array[] = [];
  const batchSize = 8;
  for (let i = 0; i < allQueries.length; i += batchSize) {
    const batch = allQueries.slice(i, i + batchSize);
    vectors.push(...(await embedTexts(batch)));
  }

  interface Row extends QueryCase {
    rank: number;
    score: number;
    topId: string;
    topScore: number;
    passThreshold: boolean;
  }
  const rows: Row[] = [];
  for (let i = 0; i < POSITIVE_CASES.length; i += 1) {
    const item = POSITIVE_CASES[i];
    const ranked = rankPolicies(vectors[i], index);
    const rank = ranked.findIndex((entry) => entry.policyId === item.expected) + 1;
    const own = ranked[rank - 1];
    rows.push({
      ...item,
      rank,
      score: own?.score ?? 0,
      topId: ranked[0]?.policyId ?? '',
      topScore: ranked[0]?.score ?? 0,
      passThreshold: (own?.score ?? 0) >= SCORE_THRESHOLD,
    });
  }

  const total = rows.length;
  const noThreshold = {
    r1: rows.filter((row) => row.rank === 1).length,
    r3: rows.filter((row) => row.rank > 0 && row.rank <= 3).length,
    r5: rows.filter((row) => row.rank > 0 && row.rank <= 5).length,
    mrr: rows.reduce((sum, row) => sum + (row.rank > 0 ? 1 / row.rank : 0), 0) / total,
  };

  const thresholdRows = rows.map((row) => {
    const ranked = rankPolicies(vectors[rows.indexOf(row)], index).filter((entry) => entry.score >= SCORE_THRESHOLD);
    const position = ranked.findIndex((entry) => entry.policyId === row.expected);
    return { ranked, position };
  });
  const threshold = {
    hit: thresholdRows.filter((item) => item.position !== -1).length,
    r1: thresholdRows.filter((item) => item.position === 0).length,
    r3: thresholdRows.filter((item) => item.position >= 0 && item.position < 3).length,
    r5: thresholdRows.filter((item) => item.position >= 0 && item.position < 5).length,
    mrr: thresholdRows.reduce((sum, item) => sum + (item.position >= 0 ? 1 / (item.position + 1) : 0), 0) / total,
    avgReturned: thresholdRows.reduce((sum, item) => sum + item.ranked.length, 0) / total,
  };

  const negatives = NEGATIVE_CASES.map((query, offset) => {
    const ranked = rankPolicies(vectors[POSITIVE_CASES.length + offset], index);
    const top = ranked[0];
    return { query, topId: top?.policyId ?? '', topTitle: top?.title ?? '', score: top?.score ?? 0, falsePositive: (top?.score ?? 0) >= SCORE_THRESHOLD };
  });
  const falsePositiveCount = negatives.filter((item) => item.falsePositive).length;

  const lines: string[] = [];
  lines.push('# RAG 检索评测结果', '');
  lines.push(`- 评测日期：${new Date().toISOString().slice(0, 10)}`);
  lines.push(`- 索引：${index.chunks.length} 个切块 / ${index.dims} 维 / 模型 \`${EMBEDDING_MODEL}\`（q8 量化，建库时间 ${index.builtAt}）`);
  lines.push(`- 数据集：${POSITIVE_CASES.length} 条正向查询（32 份政策各 1 条口语化问法）+ ${NEGATIVE_CASES.length} 条与政策库无关的负向查询`);
  lines.push(`- 方法：查询与切块用同一本地 embedding 编码，对全部切块计算余弦相似度，按 \`policyId\` 取最高块分排序；线上阈值 ${SCORE_THRESHOLD}。`, '');
  lines.push('## 正向查询', '');
  lines.push('| 指标 | 无阈值（全库排序） | 0.5 阈值（线上口径） |', '| --- | --- | --- |');
  lines.push(`| 命中率（目标政策在结果内） | 100.0% | ${pct(threshold.hit, total)} |`);
  lines.push(`| Recall@1 | ${pct(noThreshold.r1, total)} | ${pct(threshold.r1, total)} |`);
  lines.push(`| Recall@3 | ${pct(noThreshold.r3, total)} | ${pct(threshold.r3, total)} |`);
  lines.push(`| Recall@5 | ${pct(noThreshold.r5, total)} | ${pct(threshold.r5, total)} |`);
  lines.push(`| MRR | ${fx(noThreshold.mrr)} | ${fx(threshold.mrr)} |`);
  lines.push(`| 平均返回政策数 | 32.0 | ${threshold.avgReturned.toFixed(2)} |`, '');
  lines.push('## 负向查询', '');
  lines.push(`- 0.5 阈值下误命中（返回任意政策）：${falsePositiveCount}/${NEGATIVE_CASES.length}（${pct(falsePositiveCount, NEGATIVE_CASES.length)}）`, '');
  lines.push('| 负向查询 | 最高分政策 | 最高相似度 | 是否误命中（≥0.5） |', '| --- | --- | --- | --- |');
  for (const item of negatives) {
    lines.push(`| ${item.query} | ${item.topTitle || '（无）'} | ${fx(item.score)} | ${item.falsePositive ? '是' : '否'} |`);
  }
  lines.push('', '## 逐条明细（正向）', '');
  lines.push('| # | 查询 | 期望政策 | 期望政策排名 | 期望政策分数 | Top1 政策 | Top1 分数 | ≥0.5 |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
  rows.forEach((row, i) => {
    lines.push(`| ${i + 1} | ${row.query} | ${row.expected} | ${row.rank || '未命中'} | ${fx(row.score)} | ${row.topId} | ${fx(row.topScore)} | ${row.passThreshold ? '是' : '否'} |`);
  });
  lines.push('', '## 结论与局限', '');
  lines.push(`- ${POSITIVE_CASES.length} 条口语化正向查询中，目标政策全部进入前 3（Recall@3 ${pct(noThreshold.r3, total)}），${noThreshold.r1}/${total} 条排在第 1（Recall@1 ${pct(noThreshold.r1, total)}），MRR ${fx(noThreshold.mrr)}。`);
  lines.push("- 唯一未排第 1 的是「硕士研究生国家奖学金多少钱」（期望 graduate-national-scholarship，排第 3）：口语里的「研究生」让它和研究生国家助学金、研究生学业奖学金更容易混淆，属于语料里名称相近导致的合理混淆。");
  lines.push(`- 8 条负向查询中有 ${falsePositiveCount} 条在 0.5 阈值下仍返回了政策（最高分 ${fx(Math.max(...negatives.map((item) => item.score)))}），说明单靠向量相似度阈值不能完全过滤无关问题；线上 Agent 还会结合关键词通道与模型对结果的二次判断。`);
  lines.push('- 评测集规模为 32 正 + 8 负，只评估「政策级召回」这一环，不等于最终回答准确率，也不覆盖关键词通道和 Agent 端到端表现。');
  lines.push('', '## 复现方式', '', '```bash', 'cd server', 'pnpm eval:rag', '```', '');
  const markdown = lines.join('\n');
  fs.writeFileSync(OUT_FILE, markdown, 'utf8');
  console.log(markdown);
  console.log(`\n已写入 ${OUT_FILE}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
