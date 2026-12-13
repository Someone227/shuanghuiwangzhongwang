/**
 * 政策图片 OCR（tesseract.js + chi_sim）。
 *
 * 多模态的第一模态：学生拍政策截图/公告照片，系统把文字读出来，
 * 再走既有的「建库 → 条件树 → 判定」链路。
 *
 * 工程约束：
 * 1. worker 全局复用 —— tesseract 初始化要加载 20MB 语言包，每次新建会拖到 10 秒以上；
 * 2. 单张图片限制 5MB、只接受图片类型，避免被当成通用文件上传口；
 * 3. 识别文本做一次清洗（去全角空格、合并空行），后续抽取更稳。
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createWorker, type Worker } from 'tesseract.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** 语言包缓存到 data/vision/tessdata，避免每台机器首次识别时又下载一次、也避免污染 server 目录 */
const CACHE_DIR = path.resolve(HERE, '..', '..', '..', 'data', 'vision', 'tessdata');

let workerPromise: Promise<Worker> | null = null;

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('chi_sim', 1, { cachePath: CACHE_DIR }).catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

function cleanText(raw: string): string {
  return (
    raw
      .replace(/\r/g, '')
      .replace(/[\u3000]/g, ' ')
      // tesseract 的中文模型按词切分，会在汉字之间留空格（「国家 助学金」），
      // 这里把「汉字 + 空格 + 汉字」收敛掉，数字与标点两侧的空格保留。
      // 用零宽断言而不是「捕获+替换」：后者的匹配会互相消耗，
      // 「学 用 于」只能消掉一处，剩下的空格要再跑一遍才干净。
      .replace(/(?<=[\u4e00-\u9fa5])[ \s]+(?=[\u4e00-\u9fa5])/g, '')
      .replace(/(?<=[\u4e00-\u9fa5])[ \s]+(?=[，。；：、！？])/g, '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .join('\n')
  );
}

export interface OcrResult {
  text: string;
  chars: number;
  confidence: number;
  durationMs: number;
}

export async function recognizeImage(buffer: Buffer): Promise<OcrResult> {
  const startedAt = Date.now();
  const worker = await getWorker();
  const { data } = await worker.recognize(buffer);
  const text = cleanText(data.text ?? '');
  return {
    text,
    chars: text.length,
    confidence: Math.round(data.confidence ?? 0),
    durationMs: Date.now() - startedAt,
  };
}
