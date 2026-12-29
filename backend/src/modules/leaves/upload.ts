import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';

export const UPLOADS_DIR = env.UPLOADS_DIR.trim()
  ? path.resolve(env.UPLOADS_DIR.trim())
  : path.resolve(process.cwd(), 'uploads');
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const ALLOWED_EXT = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ALLOWED_EXT.has(ext) ? ext : ''}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
      cb(
        new AppError(
          400,
          'INVALID_FILE_TYPE',
          'Only PDF, JPG, and PNG supporting documents are allowed.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const MAGIC_BYTES: Record<string, number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
};

function hasValidMagicBytes(filePath: string, mime: string): boolean {
  const sig = MAGIC_BYTES[mime];
  if (!sig) return false;
  const buf = Buffer.alloc(sig.length);
  const fd = fs.openSync(filePath, 'r');
  try {
    const read = fs.readSync(fd, buf, 0, sig.length, 0);
    return read === sig.length && sig.every((b, i) => buf[i] === b);
  } finally {
    fs.closeSync(fd);
  }
}

export function optionalSupportingFileUpload(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }

  upload.single('supportingFile')(req, res, (err: unknown) => {
    if (!err) {
      if (req.file && !hasValidMagicBytes(req.file.path, req.file.mimetype)) {
        fs.promises.unlink(req.file.path).catch(() => {});
        next(
          new AppError(
            400,
            'INVALID_FILE_TYPE',
            'File contents do not match the declared PDF, JPG, or PNG type.'
          )
        );
        return;
      }
      next();
      return;
    }
    if (err instanceof AppError) {
      next(err);
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      next(new AppError(400, 'FILE_TOO_LARGE', 'Supporting document must be 5 MB or smaller.'));
      return;
    }
    next(new AppError(400, 'UPLOAD_FAILED', 'Failed to process supporting document upload.'));
  });
}
