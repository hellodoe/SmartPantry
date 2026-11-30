/**
 * Domain errors. The HTTP layer maps each to a status code and a Romanian message;
 * anything else is an unexpected 500 (NFR10).
 */
import type { MessageKey } from '../shared/i18n/ro.ts';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly messageKey: MessageKey,
    readonly fields?: Record<string, string>,
  ) {
    super(messageKey);
    this.name = new.target.name;
  }
}

/** 400 with field-level messages (NFR5). */
export class ValidationError extends AppError {
  constructor(fields: Record<string, string>) {
    super(400, 'errors.validation', fields);
  }
}

/** 404: missing, or owned by another household (FR1.3). */
export class NotFoundError extends AppError {
  constructor() {
    super(404, 'errors.notFound');
  }
}

/** 409: the record is not in a state that allows the action. */
export class ConflictError extends AppError {
  constructor() {
    super(409, 'errors.conflict');
  }
}

/** 401: missing or invalid session. */
export class UnauthorizedError extends AppError {
  constructor(messageKey: MessageKey = 'errors.unauthorized') {
    super(401, messageKey);
  }
}

/** Raised when required configuration is missing at startup. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}
