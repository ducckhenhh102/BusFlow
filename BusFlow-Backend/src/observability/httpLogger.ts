import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { logger } from './logger';
import { httpRequestDurationSeconds, httpRequestsTotal } from './metrics';
import { startSpan } from './tracing';

function normalizeRoute(req: Request): string {
  const matched = (req as Request & { route?: { path?: string } }).route?.path;
  if (matched) return `${req.baseUrl || ''}${matched}`;
  const path = (req.originalUrl || req.url || '/').split('?')[0];
  return path.replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
    ':id',
  );
}

@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const startNs = process.hrtime.bigint();
    const traceparent = req.headers['traceparent'];
    const incomingTraceId =
      typeof traceparent === 'string' ? traceparent.split('-')[1] : undefined;
    const span = startSpan(
      `${req.method} ${req.path}`,
      { 'http.method': req.method, 'http.target': req.originalUrl || req.url },
      incomingTraceId,
    );

    res.setHeader('x-trace-id', span.traceId);

    res.on('finish', () => {
      const elapsedSec = Number(process.hrtime.bigint() - startNs) / 1e9;
      const route = normalizeRoute(req);
      const statusCode = String(res.statusCode);

      if (route !== '/metrics') {
        httpRequestDurationSeconds.observe(
          { method: req.method, route, status_code: statusCode },
          elapsedSec,
        );
        httpRequestsTotal.inc({
          method: req.method,
          route,
          status_code: statusCode,
        });
      }

      span.end(res.statusCode);

      logger.info({
        traceId: span.traceId,
        method: req.method,
        route,
        statusCode: res.statusCode,
        durationMs: Math.round(elapsedSec * 1000),
      });
    });

    next();
  }
}
