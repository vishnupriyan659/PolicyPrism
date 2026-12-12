import { ZodError } from 'zod';

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request or policy payload failed Zod schema validation.',
        issues: err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message
        }))
      }
    });
  }

  const statusCode = err.statusCode || (err.code === 'NOT_FOUND' ? 404 : 500);
  return res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: err.message || 'An unexpected server error occurred.'
    }
  });
}
