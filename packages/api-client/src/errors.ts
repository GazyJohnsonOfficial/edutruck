/**
 * One error type across the app. `code` is a stable errcode raised by RPCs;
 * `userMessage` is safe to display; `devMessage` goes to logs only.
 */
export class AppError extends Error {
  readonly code: string;
  readonly userMessage: string;
  readonly devMessage: string;
  readonly field?: string;

  constructor(code: string, userMessage: string, devMessage?: string, field?: string) {
    super(userMessage);
    this.name = 'AppError';
    this.code = code;
    this.userMessage = userMessage;
    this.devMessage = devMessage ?? userMessage;
    if (field !== undefined) this.field = field;
  }
}

const ERRORS: Record<string, { user: string; dev?: string }> = {
  P0001: { user: 'Something went wrong. Please try again.' },
  '42501': { user: 'You do not have permission to do that.' },
  '23505': { user: 'A record with these details already exists.' },
  '23503': { user: 'This record is linked to other data and cannot be changed.' },
  '23514': { user: 'The value entered is not allowed.' },
  '22P02': { user: 'Invalid input.' },
  'PGRST116': { user: 'Record not found.' },
};

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const pg = err as { code?: string; message?: string; details?: string };
  const mapped = pg.code ? ERRORS[pg.code] : undefined;
  return new AppError(
    pg.code ?? 'UNKNOWN',
    mapped?.user ?? 'Something went wrong. Please try again.',
    pg.message,
  );
}
