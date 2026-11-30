/**
 * Structured JSON logging (NFR10). Never pass passwords, tokens, emails or images here.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  log(level: LogLevel, message: string, context?: Record<string, unknown>): void;
}

function serializeError(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    return { errorName: error.name, errorMessage: error.message, stack: error.stack };
  }
  return { errorValue: String(error) };
}

/** Writes one JSON line per entry to the console. */
export const consoleLogger: Logger = {
  log(level, message, context = {}) {
    const { error, ...rest } = context;
    const entry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      ...rest,
      ...(error === undefined ? {} : serializeError(error)),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  },
};

/** Discards everything; used by tests that assert on behaviour, not logs. */
export const silentLogger: Logger = {
  log() {},
};
