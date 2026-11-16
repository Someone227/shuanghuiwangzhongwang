/**
 * 申请进度追踪的纯逻辑。
 *
 * 目前只有一件事：从政策原文的时间节点里推断「下一个还没过的日期」，
 * 给申请单一个默认截止日。解析复用申报日历的 parseDeadlineText，
 * 同样是规则匹配，不调用大模型。
 */
import { parseDeadlineText } from './calendar.js';
import type { Policy } from './types.js';

/** 补零成两位 */
const pad2 = (n: number): string => (n < 10 ? '0' + n : String(n));

/**
 * 推断某份政策的下一个日期。
 *
 * - 原文给了具体年份的日期（如 2025-08-31）：只在这一天还没过时返回；
 * - 「每年 9 月 30 日前」这类年度节点：今年还没到就取今年，过了就取明年；
 * - 只有月份（「每年 6 月底」）：按当月最后一天算；
 * - 相对时限（「受理之日起 30 个工作日内」）：推断不出具体日期，返回 null。
 */
export function inferNextDeadline(policy: Policy, now = new Date()): string | null {
  let best: string | null = null;
  for (const item of policy.deadlines) {
    const parsed = parseDeadlineText(item.date ?? item.label);
    if (parsed.months.length === 0) continue;

    const month = parsed.months[0] as number;
    const day = parsed.day ?? new Date(now.getFullYear(), month, 0).getDate();
    let year = parsed.year ?? now.getFullYear();
    let candidate = new Date(year, month - 1, day);

    // 年度节点：今年的这一天已经过了，就顺延到明年
    if (parsed.year === undefined && candidate.getTime() < now.getTime()) {
      year += 1;
      candidate = new Date(year, month - 1, day);
    }
    if (candidate.getTime() < now.getTime()) continue;

    const iso = year + '-' + pad2(month) + '-' + pad2(day);
    if (!best || iso < best) best = iso;
  }
  return best;
}
