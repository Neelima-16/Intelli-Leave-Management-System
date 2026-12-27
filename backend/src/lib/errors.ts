import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | null;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> | null = null
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: 'Requested endpoint does not exist.',
    details: null,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      code: err.code,
      message: err.message,
      details: err.details,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      code: 'VALIDATION_FAILED',
      message: 'Request validation failed.',
      details: { issues: err.issues },
    });
    return;
  }

  const errCode = (err as { code?: unknown } | null)?.code;
  if (errCode === 11000 || errCode === 'P2002') {
    res.status(409).json({
      code: 'CONFLICT',
      message: 'A record with the same unique key already exists.',
      details: null,
    });
    return;
  }

  if ((err as { type?: unknown } | null)?.type === 'entity.parse.failed') {
    res.status(400).json({
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
      details: null,
    });
    return;
  }

  console.error(err);
  const isProd = process.env.NODE_ENV === 'production';
  const message =
    !isProd && err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message,
    details: null,
  });
}
