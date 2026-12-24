import type { AgentEvent } from '@/lib/agent';

export interface AdvisorReplay {
  question: string;
  recordedAt: string;
  durationMs: number;
  events: AgentEvent[];
}

/**
 * 在线演示版（纯静态）使用的 AI 顾问回放。
 * 2026-12-24 在本地服务端版真实运行录制：search_policies → get_policy_detail → match_policy，
 * 国家助学金 9/9 通过。没有改动任何字段，前端按真实 SSE 事件流同样的方式渲染。
 */
export const ADVISOR_REPLAY: AdvisorReplay = {
  "question": "我是公办普通本科高校的大二全日制本科生，不是教育部直属师范院校的免费师范生，已经通过学校家庭经济困难认定，平时遵纪守法、诚实守信、学习勤奋、生活俭朴，拥护党的领导，想申请国家助学金，能申吗？",
  "recordedAt": "2026-12-24T12:31:25.939Z",
  "durationMs": 7155,
  "events": [
    {
      "type": "tool_call",
      "call": {
        "id": "call_00_FzLXa4RV7JTnBYyikWw30600",
        "name": "search_policies",
        "args": {
          "query": "国家助学金"
        }
      }
    },
    {
      "type": "tool_result",
      "result": {
        "id": "call_00_FzLXa4RV7JTnBYyikWw30600",
        "name": "search_policies",
        "ok": true,
        "summary": "命中 5 份政策：\n- 普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）（id: national-education-grant，助学金，来源：关键词+语义，分 100）\n- 研究生国家助学金管理暂行办法（财教〔2013〕220号）（id: graduate-stipend，助学金，来源：关键词+语义，分 100）\n- 研究生学业奖学金管理暂行办法（财教〔2013〕219号）（id: graduate-academic-scholarship，奖学金，来源：关键词，分 100）\n- 普通高中家庭经济困难学生国家资助制度（财教〔2010〕356号）（id: highschool-grant-system，普通高中，来源：关键词，分 100）\n- 普通本科高校、高等职业学校国家励志奖学金管理暂行办法（财教〔2007〕91号）（id: national-inspiring-scholarship，奖学金，来源：关键词，分 100）",
        "data": {
          "hits": [
            {
              "id": "national-education-grant",
              "title": "普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）",
              "category": "助学金",
              "issuer": "财政部、教育部",
              "year": 2007,
              "score": 100,
              "snippet": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
              "ref": "第三条",
              "kind": "section",
              "sources": [
                "semantic",
                "keyword"
              ],
              "keywordScore": 100,
              "semanticScore": 66
            },
            {
              "id": "graduate-stipend",
              "title": "研究生国家助学金管理暂行办法（财教〔2013〕220号）",
              "category": "助学金",
              "issuer": "财政部、教育部",
              "year": 2013,
              "score": 100,
              "snippet": "研究生国家助学金用于资助全国普通高等学校纳入全国研究生招生计划的所有全日制研究生（有固定工资收入的除外），补助研究生基本生活支出。获得资助的研究生须具有中华人民共和国国籍。",
              "ref": "第二条",
              "kind": "section",
              "sources": [
                "semantic",
                "keyword"
              ],
              "keywordScore": 100,
              "semanticScore": 66
            },
            {
              "id": "graduate-academic-scholarship",
              "title": "研究生学业奖学金管理暂行办法（财教〔2013〕219号）",
              "category": "奖学金",
              "issuer": "财政部、教育部",
              "year": 2013,
              "score": 100,
              "snippet": "获得研究生学业奖学金奖励的研究生，可以同时获得研究生国家奖学金、研究生国家助学金等其他研究生国家奖助政策以及校内其他研究生奖助政策资助。",
              "ref": "第八条",
              "kind": "section",
              "sources": [
                "keyword"
              ],
              "keywordScore": 100
            },
            {
              "id": "highschool-grant-system",
              "title": "普通高中家庭经济困难学生国家资助制度（财教〔2010〕356号）",
              "category": "普通高中",
              "issuer": "财政部、教育部",
              "year": 2010,
              "score": 100,
              "snippet": "从2010年秋季学期起，中央与地方共同设立国家助学金，用于资助普通高中在校生中的家庭经济困难学生，资助面约占全国普通高中在校生总数的20%。财政部、教育部根据生源情况、平均生活费用…",
              "ref": "二、（一）建立国家助学金制度",
              "kind": "section",
              "sources": [
                "keyword"
              ],
              "keywordScore": 100
            },
            {
              "id": "national-inspiring-scholarship",
              "title": "普通本科高校、高等职业学校国家励志奖学金管理暂行办法（财教〔2007〕91号）",
              "category": "奖学金",
              "issuer": "财政部、教育部",
              "year": 2007,
              "score": 100,
              "snippet": "国家励志奖学金按学年申请和评审。申请国家励志奖学金的学生为高校在校生中二年级以上（含二年级）的学生。同一学年内，申请国家励志奖学金的学生可以同时申请并获得国家助学金，但不能同时获得…",
              "ref": "第十二条",
              "kind": "section",
              "sources": [
                "keyword"
              ],
              "keywordScore": 100
            }
          ]
        },
        "durationMs": 1078
      }
    },
    {
      "type": "tool_call",
      "call": {
        "id": "call_00_ZJhEgMtqTjkBpVP1GUSY2907",
        "name": "get_policy_detail",
        "args": {
          "policyId": "national-education-grant"
        }
      }
    },
    {
      "type": "tool_result",
      "result": {
        "id": "call_00_ZJhEgMtqTjkBpVP1GUSY2907",
        "name": "get_policy_detail",
        "ok": true,
        "summary": "《普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）》（助学金 · 财政部、教育部 · 2007）\n条件组 4 个，材料 1 项，时间节点 2 条。\n可填字段（match_policy.profile 的 key 只能用这些，选项必须用原文）：\n- student.status（学生身份）：单选：全日制普通本科 / 全日制高等职业 / 全日制高等专科 / 全日制第二学士学位 / 其他\n- school.type（学校类型）：单选：公办普通本科高校 / 公办高等职业学校 / 公办高等专科学校 / 民办高校（含独立学院） / 其他\n- school.isNormalFree（是否为试行免费教育的教育部直属师范院校师范类专业）：布尔值 true/false\n- family.economicDifficulty（家庭经济困难认定情况）：单选：已认定为家庭经济困难 / 未认定 / 不确定\n- personal.political（热爱社会主义祖国，拥护中国共产党的领导）：布尔值 true/false\n- personal.lawAbiding（遵守宪法和法律，遵守学校规章制度）：布尔值 true/false\n- personal.honest（诚实守信，道德品质优良）：布尔值 true/false\n- personal.diligent（勤奋学习，积极上进）：布尔值 true/false\n- personal.thrifty（生活俭朴）：布尔值 true/false\n· 学籍与学校资格（全部满足）：全日制本专科（含高职、第二学士学位）在校生；就读于国家批准设立的全日制普通本科高校、高等职业学校或高等专科学校\n· 家庭经济困难（全部满足）：家庭经济困难学生\n· 基本申请条件（全部满足）：热爱社会主义祖国，拥护中国共产党的领导；遵守宪法和法律，遵守学校规章制度；诚实守信，道德品质优良；勤奋学习，积极上进；生活俭朴\n· 排除性条件（全部满足）：非试行免费教育的教育部直属师范院校师范类专业学生\n注意：【现行标准】财教〔2024〕181号：自2024年秋季学期起，本专科生国家助学金平均资助标准由每生每年3300元提高到3700元，高校在每生每年2500—5000元范围内自主确定，可分为2—3档。",
        "data": {
          "id": "national-education-grant",
          "title": "普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）",
          "category": "助学金",
          "channels": [],
          "groups": [
            {
              "name": "学籍与学校资格",
              "logic": "all",
              "conditions": [
                {
                  "label": "全日制本专科（含高职、第二学士学位）在校生",
                  "requirement": "属于 「全日制普通本科」 或 「全日制高等职业」 或 「全日制高等专科」 或 「全日制第二学士学位」",
                  "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                  "required": true
                },
                {
                  "label": "就读于国家批准设立的全日制普通本科高校、高等职业学校或高等专科学校",
                  "requirement": "属于 「公办普通本科高校」 或 「公办高等职业学校」 或 「公办高等专科学校」 或 「民办高校（含独立学院）」",
                  "quote": "本办法所称普通本科高校、高等职业学校是指根据国家有关规定批准设立、实施高等学历教育的全日制普通本科高等学校、高等职业学校和高等专科学校（以下简称高校）。",
                  "required": true
                }
              ]
            },
            {
              "name": "家庭经济困难",
              "logic": "all",
              "conditions": [
                {
                  "label": "家庭经济困难学生",
                  "requirement": "等于 「已认定为家庭经济困难」",
                  "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                  "required": true
                }
              ]
            },
            {
              "name": "基本申请条件",
              "logic": "all",
              "conditions": [
                {
                  "label": "热爱社会主义祖国，拥护中国共产党的领导",
                  "requirement": "等于 「是」",
                  "quote": "1.热爱社会主义祖国，拥护中国共产党的领导；",
                  "required": true
                },
                {
                  "label": "遵守宪法和法律，遵守学校规章制度",
                  "requirement": "等于 「是」",
                  "quote": "2.遵守宪法和法律，遵守学校规章制度；",
                  "required": true
                },
                {
                  "label": "诚实守信，道德品质优良",
                  "requirement": "等于 「是」",
                  "quote": "3.诚实守信，道德品质优良；",
                  "required": true
                },
                {
                  "label": "勤奋学习，积极上进",
                  "requirement": "等于 「是」",
                  "quote": "4.勤奋学习，积极上进；",
                  "required": true
                },
                {
                  "label": "生活俭朴",
                  "requirement": "等于 「是」",
                  "quote": "5.家庭经济困难，生活俭朴。",
                  "required": true
                }
              ]
            },
            {
              "name": "排除性条件",
              "logic": "all",
              "conditions": [
                {
                  "label": "非试行免费教育的教育部直属师范院校师范类专业学生",
                  "requirement": "等于 「否」",
                  "quote": "试行免费教育的教育部直属师范院校师范类专业学生，不再同时获得国家助学金。",
                  "required": true
                }
              ]
            }
          ],
          "materials": [
            {
              "name": "《普通本科高校、高等职业学校国家助学金申请表》",
              "required": true
            }
          ],
          "deadlines": [
            "学生向学校提出申请",
            "高校完成评审并报备案"
          ],
          "alertNotes": [
            "【现行标准】财教〔2024〕181号：自2024年秋季学期起，本专科生国家助学金平均资助标准由每生每年3300元提高到3700元，高校在每生每年2500—5000元范围内自主确定，可分为2—3档。"
          ]
        },
        "durationMs": 2
      }
    },
    {
      "type": "tool_call",
      "call": {
        "id": "call_00_ycFjB12zFtr00GtqlkFE2632",
        "name": "match_policy",
        "args": {
          "policyId": "national-education-grant",
          "profile": {
            "student.status": "全日制普通本科",
            "school.type": "公办普通本科高校",
            "school.isNormalFree": false,
            "family.economicDifficulty": "已认定为家庭经济困难",
            "personal.political": true,
            "personal.lawAbiding": true,
            "personal.honest": true,
            "personal.diligent": true,
            "personal.thrifty": true
          }
        }
      }
    },
    {
      "type": "tool_result",
      "result": {
        "id": "call_00_ycFjB12zFtr00GtqlkFE2632",
        "name": "match_policy",
        "ok": true,
        "summary": "《普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）》判定结论：符合条件的概率很高：9 项硬性条件全部满足，可以着手准备材料了。\n通过 9 条，不满足 0 条，待补充 0 条。",
        "data": {
          "policyId": "national-education-grant",
          "policyTitle": "普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）",
          "overall": "pass",
          "headline": "符合条件的概率很高：9 项硬性条件全部满足，可以着手准备材料了。",
          "summary": {
            "pass": 9,
            "fail": 0,
            "unknown": 0,
            "warn": 0,
            "requiredTotal": 9
          },
          "missingFields": [],
          "result": {
            "policyId": "national-education-grant",
            "overall": "pass",
            "groups": [
              {
                "groupId": "g1",
                "name": "学籍与学校资格",
                "logic": "all",
                "verdict": "pass",
                "conditionResults": [
                  {
                    "conditionId": "c1",
                    "groupId": "g1",
                    "label": "全日制本专科（含高职、第二学士学位）在校生",
                    "verdict": "pass",
                    "reason": "你的情况是「全日制普通本科」",
                    "actual": "全日制普通本科",
                    "expected": "属于「全日制普通本科 或 全日制高等职业 或 全日制高等专科 或 全日制第二学士学位」之一",
                    "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                    "docRef": "s2",
                    "hint": "非全日制或非本专科在校生不符合申请资格，可咨询学校其他资助项目。"
                  },
                  {
                    "conditionId": "c2",
                    "groupId": "g1",
                    "label": "就读于国家批准设立的全日制普通本科高校、高等职业学校或高等专科学校",
                    "verdict": "pass",
                    "reason": "你的情况是「公办普通本科高校」",
                    "actual": "公办普通本科高校",
                    "expected": "属于「公办普通本科高校 或 公办高等职业学校 或 公办高等专科学校 或 民办高校（含独立学院）」之一",
                    "quote": "本办法所称普通本科高校、高等职业学校是指根据国家有关规定批准设立、实施高等学历教育的全日制普通本科高等学校、高等职业学校和高等专科学校（以下简称高校）。",
                    "docRef": "s1",
                    "hint": "就读学校须为国家批准设立、实施高等学历教育的全日制高校；民办高校需符合规范办学及提取经费条件。"
                  }
                ]
              },
              {
                "groupId": "g2",
                "name": "家庭经济困难",
                "logic": "all",
                "verdict": "pass",
                "conditionResults": [
                  {
                    "conditionId": "c3",
                    "groupId": "g2",
                    "label": "家庭经济困难学生",
                    "verdict": "pass",
                    "reason": "你的情况是「已认定为家庭经济困难」",
                    "actual": "已认定为家庭经济困难",
                    "expected": "等于「已认定为家庭经济困难」",
                    "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                    "docRef": "s2",
                    "hint": "需先通过学校家庭经济困难学生认定；如未认定，请向学校学生资助管理中心咨询认定流程。"
                  }
                ]
              },
              {
                "groupId": "g3",
                "name": "基本申请条件",
                "logic": "all",
                "verdict": "pass",
                "conditionResults": [
                  {
                    "conditionId": "c4",
                    "groupId": "g3",
                    "label": "热爱社会主义祖国，拥护中国共产党的领导",
                    "verdict": "pass",
                    "reason": "你的情况是「是」",
                    "actual": true,
                    "expected": "等于「是」",
                    "quote": "1.热爱社会主义祖国，拥护中国共产党的领导；",
                    "docRef": "s4",
                    "hint": "此项为思想政治表现要求，需由学校评审综合考察。"
                  },
                  {
                    "conditionId": "c5",
                    "groupId": "g3",
                    "label": "遵守宪法和法律，遵守学校规章制度",
                    "verdict": "pass",
                    "reason": "你的情况是「是」",
                    "actual": true,
                    "expected": "等于「是」",
                    "quote": "2.遵守宪法和法律，遵守学校规章制度；",
                    "docRef": "s4",
                    "hint": "如有违纪记录可能影响申请，请向学校确认具体评审标准。"
                  },
                  {
                    "conditionId": "c6",
                    "groupId": "g3",
                    "label": "诚实守信，道德品质优良",
                    "verdict": "pass",
                    "reason": "你的情况是「是」",
                    "actual": true,
                    "expected": "等于「是」",
                    "quote": "3.诚实守信，道德品质优良；",
                    "docRef": "s4",
                    "hint": "此项为品德表现要求，需由学校评审综合考察。"
                  },
                  {
                    "conditionId": "c7",
                    "groupId": "g3",
                    "label": "勤奋学习，积极上进",
                    "verdict": "pass",
                    "reason": "你的情况是「是」",
                    "actual": true,
                    "expected": "等于「是」",
                    "quote": "4.勤奋学习，积极上进；",
                    "docRef": "s4",
                    "hint": "此项为学习态度要求，需由学校评审综合考察。"
                  },
                  {
                    "conditionId": "c8",
                    "groupId": "g3",
                    "label": "生活俭朴",
                    "verdict": "pass",
                    "reason": "你的情况是「是」",
                    "actual": true,
                    "expected": "等于「是」",
                    "quote": "5.家庭经济困难，生活俭朴。",
                    "docRef": "s4",
                    "hint": "此项为生活作风要求，需由学校评审综合考察。"
                  }
                ]
              },
              {
                "groupId": "g4",
                "name": "排除性条件",
                "logic": "all",
                "verdict": "pass",
                "conditionResults": [
                  {
                    "conditionId": "c9",
                    "groupId": "g4",
                    "label": "非试行免费教育的教育部直属师范院校师范类专业学生",
                    "verdict": "pass",
                    "reason": "你的情况是「否」",
                    "actual": false,
                    "expected": "等于「否」",
                    "quote": "试行免费教育的教育部直属师范院校师范类专业学生，不再同时获得国家助学金。",
                    "docRef": "s6",
                    "hint": "免费师范生不再同时获得国家助学金，可关注其他奖助项目。"
                  }
                ]
              }
            ],
            "channels": [],
            "conditions": [
              {
                "conditionId": "c1",
                "groupId": "g1",
                "label": "全日制本专科（含高职、第二学士学位）在校生",
                "verdict": "pass",
                "reason": "你的情况是「全日制普通本科」",
                "actual": "全日制普通本科",
                "expected": "属于「全日制普通本科 或 全日制高等职业 或 全日制高等专科 或 全日制第二学士学位」之一",
                "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                "docRef": "s2",
                "hint": "非全日制或非本专科在校生不符合申请资格，可咨询学校其他资助项目。"
              },
              {
                "conditionId": "c2",
                "groupId": "g1",
                "label": "就读于国家批准设立的全日制普通本科高校、高等职业学校或高等专科学校",
                "verdict": "pass",
                "reason": "你的情况是「公办普通本科高校」",
                "actual": "公办普通本科高校",
                "expected": "属于「公办普通本科高校 或 公办高等职业学校 或 公办高等专科学校 或 民办高校（含独立学院）」之一",
                "quote": "本办法所称普通本科高校、高等职业学校是指根据国家有关规定批准设立、实施高等学历教育的全日制普通本科高等学校、高等职业学校和高等专科学校（以下简称高校）。",
                "docRef": "s1",
                "hint": "就读学校须为国家批准设立、实施高等学历教育的全日制高校；民办高校需符合规范办学及提取经费条件。"
              },
              {
                "conditionId": "c3",
                "groupId": "g2",
                "label": "家庭经济困难学生",
                "verdict": "pass",
                "reason": "你的情况是「已认定为家庭经济困难」",
                "actual": "已认定为家庭经济困难",
                "expected": "等于「已认定为家庭经济困难」",
                "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                "docRef": "s2",
                "hint": "需先通过学校家庭经济困难学生认定；如未认定，请向学校学生资助管理中心咨询认定流程。"
              },
              {
                "conditionId": "c4",
                "groupId": "g3",
                "label": "热爱社会主义祖国，拥护中国共产党的领导",
                "verdict": "pass",
                "reason": "你的情况是「是」",
                "actual": true,
                "expected": "等于「是」",
                "quote": "1.热爱社会主义祖国，拥护中国共产党的领导；",
                "docRef": "s4",
                "hint": "此项为思想政治表现要求，需由学校评审综合考察。"
              },
              {
                "conditionId": "c5",
                "groupId": "g3",
                "label": "遵守宪法和法律，遵守学校规章制度",
                "verdict": "pass",
                "reason": "你的情况是「是」",
                "actual": true,
                "expected": "等于「是」",
                "quote": "2.遵守宪法和法律，遵守学校规章制度；",
                "docRef": "s4",
                "hint": "如有违纪记录可能影响申请，请向学校确认具体评审标准。"
              },
              {
                "conditionId": "c6",
                "groupId": "g3",
                "label": "诚实守信，道德品质优良",
                "verdict": "pass",
                "reason": "你的情况是「是」",
                "actual": true,
                "expected": "等于「是」",
                "quote": "3.诚实守信，道德品质优良；",
                "docRef": "s4",
                "hint": "此项为品德表现要求，需由学校评审综合考察。"
              },
              {
                "conditionId": "c7",
                "groupId": "g3",
                "label": "勤奋学习，积极上进",
                "verdict": "pass",
                "reason": "你的情况是「是」",
                "actual": true,
                "expected": "等于「是」",
                "quote": "4.勤奋学习，积极上进；",
                "docRef": "s4",
                "hint": "此项为学习态度要求，需由学校评审综合考察。"
              },
              {
                "conditionId": "c8",
                "groupId": "g3",
                "label": "生活俭朴",
                "verdict": "pass",
                "reason": "你的情况是「是」",
                "actual": true,
                "expected": "等于「是」",
                "quote": "5.家庭经济困难，生活俭朴。",
                "docRef": "s4",
                "hint": "此项为生活作风要求，需由学校评审综合考察。"
              },
              {
                "conditionId": "c9",
                "groupId": "g4",
                "label": "非试行免费教育的教育部直属师范院校师范类专业学生",
                "verdict": "pass",
                "reason": "你的情况是「否」",
                "actual": false,
                "expected": "等于「否」",
                "quote": "试行免费教育的教育部直属师范院校师范类专业学生，不再同时获得国家助学金。",
                "docRef": "s6",
                "hint": "免费师范生不再同时获得国家助学金，可关注其他奖助项目。"
              }
            ],
            "summary": {
              "pass": 9,
              "fail": 0,
              "unknown": 0,
              "warn": 0,
              "requiredTotal": 9
            },
            "headline": "符合条件的概率很高：9 项硬性条件全部满足，可以着手准备材料了。",
            "missingMaterials": [],
            "nextSteps": [
              "按材料清单准备原件与复印件",
              "留意时间节点：学生向学校提出申请（按学年申请和评审）",
              "留意时间节点：高校完成评审并报备案（由高校学生资助管理机构组织评审并报学校领导集体研究通过）"
            ]
          }
        },
        "durationMs": 26
      }
    },
    {
      "type": "verdict",
      "payload": {
        "policyId": "national-education-grant",
        "policyTitle": "普通本科高校、高等职业学校国家助学金管理暂行办法（财教〔2007〕92号）",
        "overall": "pass",
        "headline": "符合条件的概率很高：9 项硬性条件全部满足，可以着手准备材料了。",
        "summary": {
          "pass": 9,
          "fail": 0,
          "unknown": 0,
          "warn": 0,
          "requiredTotal": 9
        },
        "missingFields": [],
        "result": {
          "policyId": "national-education-grant",
          "overall": "pass",
          "groups": [
            {
              "groupId": "g1",
              "name": "学籍与学校资格",
              "logic": "all",
              "verdict": "pass",
              "conditionResults": [
                {
                  "conditionId": "c1",
                  "groupId": "g1",
                  "label": "全日制本专科（含高职、第二学士学位）在校生",
                  "verdict": "pass",
                  "reason": "你的情况是「全日制普通本科」",
                  "actual": "全日制普通本科",
                  "expected": "属于「全日制普通本科 或 全日制高等职业 或 全日制高等专科 或 全日制第二学士学位」之一",
                  "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                  "docRef": "s2",
                  "hint": "非全日制或非本专科在校生不符合申请资格，可咨询学校其他资助项目。"
                },
                {
                  "conditionId": "c2",
                  "groupId": "g1",
                  "label": "就读于国家批准设立的全日制普通本科高校、高等职业学校或高等专科学校",
                  "verdict": "pass",
                  "reason": "你的情况是「公办普通本科高校」",
                  "actual": "公办普通本科高校",
                  "expected": "属于「公办普通本科高校 或 公办高等职业学校 或 公办高等专科学校 或 民办高校（含独立学院）」之一",
                  "quote": "本办法所称普通本科高校、高等职业学校是指根据国家有关规定批准设立、实施高等学历教育的全日制普通本科高等学校、高等职业学校和高等专科学校（以下简称高校）。",
                  "docRef": "s1",
                  "hint": "就读学校须为国家批准设立、实施高等学历教育的全日制高校；民办高校需符合规范办学及提取经费条件。"
                }
              ]
            },
            {
              "groupId": "g2",
              "name": "家庭经济困难",
              "logic": "all",
              "verdict": "pass",
              "conditionResults": [
                {
                  "conditionId": "c3",
                  "groupId": "g2",
                  "label": "家庭经济困难学生",
                  "verdict": "pass",
                  "reason": "你的情况是「已认定为家庭经济困难」",
                  "actual": "已认定为家庭经济困难",
                  "expected": "等于「已认定为家庭经济困难」",
                  "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
                  "docRef": "s2",
                  "hint": "需先通过学校家庭经济困难学生认定；如未认定，请向学校学生资助管理中心咨询认定流程。"
                }
              ]
            },
            {
              "groupId": "g3",
              "name": "基本申请条件",
              "logic": "all",
              "verdict": "pass",
              "conditionResults": [
                {
                  "conditionId": "c4",
                  "groupId": "g3",
                  "label": "热爱社会主义祖国，拥护中国共产党的领导",
                  "verdict": "pass",
                  "reason": "你的情况是「是」",
                  "actual": true,
                  "expected": "等于「是」",
                  "quote": "1.热爱社会主义祖国，拥护中国共产党的领导；",
                  "docRef": "s4",
                  "hint": "此项为思想政治表现要求，需由学校评审综合考察。"
                },
                {
                  "conditionId": "c5",
                  "groupId": "g3",
                  "label": "遵守宪法和法律，遵守学校规章制度",
                  "verdict": "pass",
                  "reason": "你的情况是「是」",
                  "actual": true,
                  "expected": "等于「是」",
                  "quote": "2.遵守宪法和法律，遵守学校规章制度；",
                  "docRef": "s4",
                  "hint": "如有违纪记录可能影响申请，请向学校确认具体评审标准。"
                },
                {
                  "conditionId": "c6",
                  "groupId": "g3",
                  "label": "诚实守信，道德品质优良",
                  "verdict": "pass",
                  "reason": "你的情况是「是」",
                  "actual": true,
                  "expected": "等于「是」",
                  "quote": "3.诚实守信，道德品质优良；",
                  "docRef": "s4",
                  "hint": "此项为品德表现要求，需由学校评审综合考察。"
                },
                {
                  "conditionId": "c7",
                  "groupId": "g3",
                  "label": "勤奋学习，积极上进",
                  "verdict": "pass",
                  "reason": "你的情况是「是」",
                  "actual": true,
                  "expected": "等于「是」",
                  "quote": "4.勤奋学习，积极上进；",
                  "docRef": "s4",
                  "hint": "此项为学习态度要求，需由学校评审综合考察。"
                },
                {
                  "conditionId": "c8",
                  "groupId": "g3",
                  "label": "生活俭朴",
                  "verdict": "pass",
                  "reason": "你的情况是「是」",
                  "actual": true,
                  "expected": "等于「是」",
                  "quote": "5.家庭经济困难，生活俭朴。",
                  "docRef": "s4",
                  "hint": "此项为生活作风要求，需由学校评审综合考察。"
                }
              ]
            },
            {
              "groupId": "g4",
              "name": "排除性条件",
              "logic": "all",
              "verdict": "pass",
              "conditionResults": [
                {
                  "conditionId": "c9",
                  "groupId": "g4",
                  "label": "非试行免费教育的教育部直属师范院校师范类专业学生",
                  "verdict": "pass",
                  "reason": "你的情况是「否」",
                  "actual": false,
                  "expected": "等于「否」",
                  "quote": "试行免费教育的教育部直属师范院校师范类专业学生，不再同时获得国家助学金。",
                  "docRef": "s6",
                  "hint": "免费师范生不再同时获得国家助学金，可关注其他奖助项目。"
                }
              ]
            }
          ],
          "channels": [],
          "conditions": [
            {
              "conditionId": "c1",
              "groupId": "g1",
              "label": "全日制本专科（含高职、第二学士学位）在校生",
              "verdict": "pass",
              "reason": "你的情况是「全日制普通本科」",
              "actual": "全日制普通本科",
              "expected": "属于「全日制普通本科 或 全日制高等职业 或 全日制高等专科 或 全日制第二学士学位」之一",
              "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
              "docRef": "s2",
              "hint": "非全日制或非本专科在校生不符合申请资格，可咨询学校其他资助项目。"
            },
            {
              "conditionId": "c2",
              "groupId": "g1",
              "label": "就读于国家批准设立的全日制普通本科高校、高等职业学校或高等专科学校",
              "verdict": "pass",
              "reason": "你的情况是「公办普通本科高校」",
              "actual": "公办普通本科高校",
              "expected": "属于「公办普通本科高校 或 公办高等职业学校 或 公办高等专科学校 或 民办高校（含独立学院）」之一",
              "quote": "本办法所称普通本科高校、高等职业学校是指根据国家有关规定批准设立、实施高等学历教育的全日制普通本科高等学校、高等职业学校和高等专科学校（以下简称高校）。",
              "docRef": "s1",
              "hint": "就读学校须为国家批准设立、实施高等学历教育的全日制高校；民办高校需符合规范办学及提取经费条件。"
            },
            {
              "conditionId": "c3",
              "groupId": "g2",
              "label": "家庭经济困难学生",
              "verdict": "pass",
              "reason": "你的情况是「已认定为家庭经济困难」",
              "actual": "已认定为家庭经济困难",
              "expected": "等于「已认定为家庭经济困难」",
              "quote": "国家助学金用于资助高校全日制本专科（含高职、第二学士学位）在校生中的家庭经济困难学生。",
              "docRef": "s2",
              "hint": "需先通过学校家庭经济困难学生认定；如未认定，请向学校学生资助管理中心咨询认定流程。"
            },
            {
              "conditionId": "c4",
              "groupId": "g3",
              "label": "热爱社会主义祖国，拥护中国共产党的领导",
              "verdict": "pass",
              "reason": "你的情况是「是」",
              "actual": true,
              "expected": "等于「是」",
              "quote": "1.热爱社会主义祖国，拥护中国共产党的领导；",
              "docRef": "s4",
              "hint": "此项为思想政治表现要求，需由学校评审综合考察。"
            },
            {
              "conditionId": "c5",
              "groupId": "g3",
              "label": "遵守宪法和法律，遵守学校规章制度",
              "verdict": "pass",
              "reason": "你的情况是「是」",
              "actual": true,
              "expected": "等于「是」",
              "quote": "2.遵守宪法和法律，遵守学校规章制度；",
              "docRef": "s4",
              "hint": "如有违纪记录可能影响申请，请向学校确认具体评审标准。"
            },
            {
              "conditionId": "c6",
              "groupId": "g3",
              "label": "诚实守信，道德品质优良",
              "verdict": "pass",
              "reason": "你的情况是「是」",
              "actual": true,
              "expected": "等于「是」",
              "quote": "3.诚实守信，道德品质优良；",
              "docRef": "s4",
              "hint": "此项为品德表现要求，需由学校评审综合考察。"
            },
            {
              "conditionId": "c7",
              "groupId": "g3",
              "label": "勤奋学习，积极上进",
              "verdict": "pass",
              "reason": "你的情况是「是」",
              "actual": true,
              "expected": "等于「是」",
              "quote": "4.勤奋学习，积极上进；",
              "docRef": "s4",
              "hint": "此项为学习态度要求，需由学校评审综合考察。"
            },
            {
              "conditionId": "c8",
              "groupId": "g3",
              "label": "生活俭朴",
              "verdict": "pass",
              "reason": "你的情况是「是」",
              "actual": true,
              "expected": "等于「是」",
              "quote": "5.家庭经济困难，生活俭朴。",
              "docRef": "s4",
              "hint": "此项为生活作风要求，需由学校评审综合考察。"
            },
            {
              "conditionId": "c9",
              "groupId": "g4",
              "label": "非试行免费教育的教育部直属师范院校师范类专业学生",
              "verdict": "pass",
              "reason": "你的情况是「否」",
              "actual": false,
              "expected": "等于「否」",
              "quote": "试行免费教育的教育部直属师范院校师范类专业学生，不再同时获得国家助学金。",
              "docRef": "s6",
              "hint": "免费师范生不再同时获得国家助学金，可关注其他奖助项目。"
            }
          ],
          "summary": {
            "pass": 9,
            "fail": 0,
            "unknown": 0,
            "warn": 0,
            "requiredTotal": 9
          },
          "headline": "符合条件的概率很高：9 项硬性条件全部满足，可以着手准备材料了。",
          "missingMaterials": [],
          "nextSteps": [
            "按材料清单准备原件与复印件",
            "留意时间节点：学生向学校提出申请（按学年申请和评审）",
            "留意时间节点：高校完成评审并报备案（由高校学生资助管理机构组织评审并报学校领导集体研究通过）"
          ]
        }
      }
    },
    {
      "type": "status",
      "text": "正在整理结论…"
    },
    {
      "type": "token",
      "text": "根据"
    },
    {
      "type": "token",
      "text": "刚才"
    },
    {
      "type": "token",
      "text": "的判定结果，"
    },
    {
      "type": "token",
      "text": "你申请国家助"
    },
    {
      "type": "token",
      "text": "学金的条件全部"
    },
    {
      "type": "token",
      "text": "满足：9 项"
    },
    {
      "type": "token",
      "text": "硬性条件全部"
    },
    {
      "type": "token",
      "text": "通过，0 条"
    },
    {
      "type": "token",
      "text": "不满足，0 "
    },
    {
      "type": "token",
      "text": "条待补充。具体"
    },
    {
      "type": "token",
      "text": "来说，你是公办"
    },
    {
      "type": "token",
      "text": "普通本科高校"
    },
    {
      "type": "token",
      "text": "的全日制普通"
    },
    {
      "type": "token",
      "text": "本科在校生，"
    },
    {
      "type": "token",
      "text": "已通过家庭经济"
    },
    {
      "type": "token",
      "text": "困难认定，拥护"
    },
    {
      "type": "token",
      "text": "党的领导、遵"
    },
    {
      "type": "token",
      "text": "纪"
    },
    {
      "type": "token",
      "text": "守法、诚实守信"
    },
    {
      "type": "token",
      "text": "、勤奋学习、"
    },
    {
      "type": "token",
      "text": "生活俭朴，并且"
    },
    {
      "type": "token",
      "text": "不属于教育部"
    },
    {
      "type": "token",
      "text": "直属师范院校"
    },
    {
      "type": "token",
      "text": "免费教育师范"
    },
    {
      "type": "token",
      "text": "类专业学生，"
    },
    {
      "type": "token",
      "text": "因此工具给出的"
    },
    {
      "type": "token",
      "text": "结论是「符合条件的"
    },
    {
      "type": "token",
      "text": "概率很高，可以"
    },
    {
      "type": "token",
      "text": "着手准备材料"
    },
    {
      "type": "token",
      "text": "了」。现行标准"
    },
    {
      "type": "token",
      "text": "方面，自 202"
    },
    {
      "type": "token",
      "text": "4 年秋季学期"
    },
    {
      "type": "token",
      "text": "起，本专科生"
    },
    {
      "type": "token",
      "text": "国家助学金平均"
    },
    {
      "type": "token",
      "text": "资助标准由每"
    },
    {
      "type": "token",
      "text": "生每年 330"
    },
    {
      "type": "token",
      "text": "0 元提高到"
    },
    {
      "type": "token",
      "text": " 3700 "
    },
    {
      "type": "token",
      "text": "元，高校在每"
    },
    {
      "type": "token",
      "text": "生每年 250"
    },
    {
      "type": "token",
      "text": "0—5000"
    },
    {
      "type": "token",
      "text": " 元范围内自主"
    },
    {
      "type": "token",
      "text": "确定，可分为"
    },
    {
      "type": "token",
      "text": " 2—3 档"
    },
    {
      "type": "token",
      "text": "，具体档次由"
    },
    {
      "type": "token",
      "text": "学校确定；最终"
    },
    {
      "type": "token",
      "text": "结果以学校及"
    },
    {
      "type": "token",
      "text": "主管部门"
    },
    {
      "type": "token",
      "text": "审核为准。\n\n"
    },
    {
      "type": "token",
      "text": "下一步建议："
    },
    {
      "type": "token",
      "text": "尽快联系学校"
    },
    {
      "type": "token",
      "text": "学生资助管理中心"
    },
    {
      "type": "token",
      "text": "或辅导员，确认"
    },
    {
      "type": "token",
      "text": "本学年国家助学"
    },
    {
      "type": "token",
      "text": "金的申请表格"
    },
    {
      "type": "token",
      "text": "、提交材料和"
    },
    {
      "type": "token",
      "text": "截止时间，按"
    },
    {
      "type": "token",
      "text": "学校通知准备"
    },
    {
      "type": "token",
      "text": "并提交申请；"
    },
    {
      "type": "token",
      "text": "同时可以顺便"
    },
    {
      "type": "token",
      "text": "了解国家励志"
    },
    {
      "type": "token",
      "text": "奖学金（同样"
    },
    {
      "type": "token",
      "text": "要求已认定家庭"
    },
    {
      "type": "token",
      "text": "经济困难且品"
    },
    {
      "type": "token",
      "text": "学兼优）的申请"
    },
    {
      "type": "token",
      "text": "条件，看是否"
    },
    {
      "type": "token",
      "text": "适合一并申请"
    },
    {
      "type": "token",
      "text": "。"
    },
    {
      "type": "done",
      "usage": {
        "promptTokens": 15537,
        "completionTokens": 823
      }
    }
  ]
};
