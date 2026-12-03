import type { Request, Response, NextFunction } from 'express';

/**
 * Netlify Server drops a request (502) if the response hasn't *started*
 * within 20 seconds. AI routes (Gemini with Google Search, document reading)
 * can take longer, so for those we start a 200 JSON response at once and
 * send a space every few seconds until the real answer is ready. Leading
 * whitespace is valid JSON, so the browser parses the body as usual.
 *
 * Because the status is already 200, an error is sent as
 * { error, failed: true, status } and apiFetch() turns it back into a thrown error.
 */
export function keepAlive(intervalMs = 5000) {
  return (_req: Request, res: Response, next: NextFunction) => {
    let status = 200;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
      res.write(' ');
    };
    const timer = setInterval(() => {
      if (!res.writableEnded) res.write(' ');
    }, intervalMs);
    const stop = () => clearInterval(timer);
    res.on('close', stop);
    res.on('finish', stop);

    res.status = ((code: number) => {
      status = code;
      return res;
    }) as Response['status'];

    res.json = ((body: unknown) => {
      stop();
      start();
      const payload =
        status >= 400 && body && typeof body === 'object'
          ? { ...(body as Record<string, unknown>), failed: true, status }
          : body;
      res.end(JSON.stringify(payload));
      return res;
    }) as Response['json'];

    start();
    next();
  };
}
