/**
 * 多模态路由：上传政策截图 → OCR 出文本。
 *
 * 只做「识别」不做「判定」：文本出来之后交给既有的抽取/判定链路，
 * 这样 OCR 换模型、换服务商都不影响判定语义。
 */

import { Router } from 'express';
import multer from 'multer';

import { recognizeImage } from '../vision/ocr.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (/^image\/(png|jpe?g|webp|bmp)$/i.test(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new Error('只支持 PNG / JPG / WEBP / BMP 图片'));
  },
});

export const visionRouter = Router();

visionRouter.post('/vision/ocr', upload.single('image'), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ ok: false, error: '请上传一张政策截图（字段名 image）' });
    return;
  }
  try {
    const result = await recognizeImage(file.buffer);
    res.json({ ok: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ ok: false, error: `识别失败：${message.slice(0, 200)}` });
  }
});
