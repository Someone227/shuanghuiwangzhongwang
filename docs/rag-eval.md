# RAG 检索评测结果

- 评测日期：2026-12-24
- 索引：418 个切块 / 512 维 / 模型 `Xenova/bge-small-zh-v1.5`（q8 量化，建库时间 2026-12-13T09:28:10.446Z）
- 数据集：32 条正向查询（32 份政策各 1 条口语化问法）+ 8 条与政策库无关的负向查询
- 方法：查询与切块用同一本地 embedding 编码，对全部切块计算余弦相似度，按 `policyId` 取最高块分排序；线上阈值 0.5。

## 正向查询

| 指标 | 无阈值（全库排序） | 0.5 阈值（线上口径） |
| --- | --- | --- |
| 命中率（目标政策在结果内） | 100.0% | 100.0% |
| Recall@1 | 96.9% | 96.9% |
| Recall@3 | 100.0% | 100.0% |
| Recall@5 | 100.0% | 100.0% |
| MRR | 0.979 | 0.979 |
| 平均返回政策数 | 32.0 | 17.66 |

## 负向查询

- 0.5 阈值下误命中（返回任意政策）：1/8（12.5%）

| 负向查询 | 最高分政策 | 最高相似度 | 是否误命中（≥0.5） |
| --- | --- | --- | --- |
| 四六级报名时间什么时候 | 中等职业学校学生资助工作指南（教财厅函〔2020〕8号） | 0.466 | 否 |
| 校园网怎么办理 | 高等学校勤工助学管理办法（2018年修订）（教财〔2018〕12号） | 0.493 | 否 |
| 火车票学生优惠卡怎么充值 | 中等职业学校国家助学金管理办法（财科教〔2016〕35号） | 0.529 | 是 |
| 食堂饭卡丢了怎么补办 | 中等职业学校国家助学金管理办法（财科教〔2016〕35号） | 0.499 | 否 |
| 宿舍空调遥控器去哪领 | 中西部农村订单定向免费本科医学生招生培养（教高厅函〔2023〕10号） | 0.414 | 否 |
| 图书馆借书逾期怎么赔 | 高等学校毕业生学费和国家助学贷款代偿暂行办法（财教〔2009〕15号） | 0.470 | 否 |
| 学校健身房几点开门 | 中等职业学校学生资助工作指南（教财厅函〔2020〕8号） | 0.456 | 否 |
| 期末考试什么时候出成绩 | 本专科生国家奖学金评审办法（教财函〔2019〕105号） | 0.465 | 否 |

## 逐条明细（正向）

| # | 查询 | 期望政策 | 期望政策排名 | 期望政策分数 | Top1 政策 | Top1 分数 | ≥0.5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 小学初中住校生家里穷能领生活补助吗 | compulsory-living-subsidy | 1 | 0.666 | compulsory-living-subsidy | 0.666 | 是 |
| 2 | 残疾人能领生活补贴和护理补贴吗 | disability-two-subsidies | 1 | 0.708 | disability-two-subsidies | 0.708 | 是 |
| 3 | 无劳动能力没有生活来源的人怎么认定特困 | extreme-poverty-support | 1 | 0.733 | extreme-poverty-support | 0.733 | 是 |
| 4 | 学校怎么认定家庭经济困难学生 | financial-hardship | 1 | 0.767 | financial-hardship | 0.767 | 是 |
| 5 | 幼儿园大班保教费什么时候免 | free-preschool | 1 | 0.612 | free-preschool | 0.612 | 是 |
| 6 | 义务教育阶段课本要自己花钱买吗 | free-textbook | 1 | 0.665 | free-textbook | 0.665 | 是 |
| 7 | 研究生学业奖学金怎么评 | graduate-academic-scholarship | 1 | 0.731 | graduate-academic-scholarship | 0.731 | 是 |
| 8 | 硕士研究生国家奖学金多少钱 | graduate-national-scholarship | 3 | 0.739 | graduate-stipend | 0.742 | 是 |
| 9 | 研究生国家助学金每月发多少 | graduate-stipend | 1 | 0.795 | graduate-stipend | 0.795 | 是 |
| 10 | 毕业后去基层工作学费贷款怎么代偿 | grassroots-employment-repayment | 1 | 0.700 | grassroots-employment-repayment | 0.700 | 是 |
| 11 | 普通高中家庭困难学生有什么资助 | highschool-grant-system | 1 | 0.798 | highschool-grant-system | 0.798 | 是 |
| 12 | 建档立卡家庭高中生免学杂费吗 | highschool-tuition-waiver | 1 | 0.782 | highschool-tuition-waiver | 0.782 | 是 |
| 13 | 大学生参军入伍学费怎么补偿 | military-service-grant | 1 | 0.696 | military-service-grant | 0.696 | 是 |
| 14 | 申请低保要满足什么条件 | minimum-living-guarantee | 1 | 0.693 | minimum-living-guarantee | 0.693 | 是 |
| 15 | 少数民族骨干计划考研怎么报 | minority-graduate-plan | 1 | 0.665 | minority-graduate-plan | 0.665 | 是 |
| 16 | 本科生家庭困难国家助学金怎么申请 | national-education-grant | 1 | 0.759 | national-education-grant | 0.759 | 是 |
| 17 | 国家励志奖学金需要什么条件 | national-inspiring-scholarship | 1 | 0.733 | national-inspiring-scholarship | 0.733 | 是 |
| 18 | 本专科生国家奖学金评审条件 | national-scholarship | 1 | 0.796 | national-scholarship | 0.796 | 是 |
| 19 | 农村小学生营养餐补贴 | nutrition-improvement | 1 | 0.605 | nutrition-improvement | 0.605 | 是 |
| 20 | 保研需要什么条件 | postgraduate-recommendation | 1 | 0.576 | postgraduate-recommendation | 0.576 | 是 |
| 21 | 公费师范生怎么报考 违约怎么办 | public-funded-teacher | 1 | 0.747 | public-funded-teacher | 0.747 | 是 |
| 22 | 农村订单定向免费医学生招生 | rural-medical-student | 1 | 0.715 | rural-medical-student | 0.715 | 是 |
| 23 | 生源地助学贷款怎么办理 | student-loan | 1 | 0.734 | student-loan | 0.734 | 是 |
| 24 | 家里突然遭遇火灾能申请临时救助吗 | temporary-assistance | 1 | 0.677 | temporary-assistance | 0.677 | 是 |
| 25 | 三支一扶是什么 怎么报名 | three-supports | 1 | 0.606 | three-supports | 0.606 | 是 |
| 26 | 事实无人抚养儿童怎么认定 | unaccompanied-children | 1 | 0.725 | unaccompanied-children | 0.725 | 是 |
| 27 | 退役士兵参加教育培训有什么政策 | veteran-education | 1 | 0.730 | veteran-education | 0.730 | 是 |
| 28 | 中职学生资助政策有哪些 | vocational-aid-guide | 1 | 0.725 | vocational-aid-guide | 0.725 | 是 |
| 29 | 中职国家助学金资助标准 | vocational-grant | 1 | 0.716 | vocational-grant | 0.716 | 是 |
| 30 | 中职国家奖学金申请条件 | vocational-national-scholarship | 1 | 0.771 | vocational-national-scholarship | 0.771 | 是 |
| 31 | 大学勤工助学岗位怎么申请 | work-study | 1 | 0.684 | work-study | 0.684 | 是 |
| 32 | 就业见习岗位有哪些补贴 | youth-employment-internship | 1 | 0.722 | youth-employment-internship | 0.722 | 是 |

## 结论与局限

- 32 条口语化正向查询中，目标政策全部进入前 3（Recall@3 100.0%），31/32 条排在第 1（Recall@1 96.9%），MRR 0.979。
- 唯一未排第 1 的是「硕士研究生国家奖学金多少钱」（期望 graduate-national-scholarship，排第 3）：口语里的「研究生」让它和研究生国家助学金、研究生学业奖学金更容易混淆，属于语料里名称相近导致的合理混淆。
- 8 条负向查询中有 1 条在 0.5 阈值下仍返回了政策（最高分 0.529），说明单靠向量相似度阈值不能完全过滤无关问题；线上 Agent 还会结合关键词通道与模型对结果的二次判断。
- 评测集规模为 32 正 + 8 负，只评估「政策级召回」这一环，不等于最终回答准确率，也不覆盖关键词通道和 Agent 端到端表现。

## 复现方式

```bash
cd server
pnpm eval:rag
```
