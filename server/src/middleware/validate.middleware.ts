import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { AppError } from '../utils/errors.js';
import { stripNoSqlOperators } from '../utils/sanitize.js';

interface ValidationSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.body) {
      const sanitizedBody = stripNoSqlOperators(req.body);
      const result = schemas.body.safeParse(sanitizedBody);
      if (!result.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload', result.error.issues);
      }
      req.body = result.data;
    }

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid route parameters', result.error.issues);
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', result.error.issues);
      }
    }

    next();
  };
}
