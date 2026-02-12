import { Request, Response, NextFunction } from 'express';
import { HttpError } from 'http-errors';
import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';

interface ErrorResponse {
  error: {
    message: string;
    code?: string;
    details?: unknown;
    stack?: string;
  };
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  logger.error('Error:', err);

  const response: ErrorResponse = {
    error: {
      message: 'Internal server error',
    },
  };

  let statusCode = 500;

  // HTTP errors (from http-errors)
  if (err instanceof HttpError) {
    statusCode = err.statusCode;
    response.error.message = err.message;
    response.error.code = err.name;
  }
  // Zod validation errors
  else if (err instanceof ZodError) {
    statusCode = 400;
    response.error.message = 'Validation error';
    response.error.code = 'VALIDATION_ERROR';
    response.error.details = err.errors.map((e) => ({
      path: e.path.join('.'),
      message: e.message,
    }));
  }
  // MongoDB duplicate key error
  else if ((err as { code?: number }).code === 11000) {
    statusCode = 409;
    response.error.message = 'Resource already exists';
    response.error.code = 'DUPLICATE_ERROR';
  }
  // MongoDB validation error
  else if (err.name === 'ValidationError') {
    statusCode = 400;
    response.error.message = err.message;
    response.error.code = 'VALIDATION_ERROR';
  }
  // JWT errors
  else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    response.error.message = 'Invalid token';
    response.error.code = 'INVALID_TOKEN';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    response.error.message = 'Token expired';
    response.error.code = 'TOKEN_EXPIRED';
  }
  // Generic error
  else {
    response.error.message = err.message || 'Internal server error';
  }

  // Include stack trace in development
  if (config.nodeEnv === 'development') {
    response.error.stack = err.stack;
  }

  res.status(statusCode).json(response);
}
