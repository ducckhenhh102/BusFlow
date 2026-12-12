import { randomBytes } from 'crypto';

export interface SpanHandle {
  traceId: string;
  spanId: string;
  name: string;
  startTimeUnixNano: string;
  attributes: Record<string, string | number | boolean>;
  end: (statusCode?: number) => void;
}

const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '';
const serviceName = process.env.OTEL_SERVICE_NAME || 'busflow-backend';
let tracingInitialized = false;

export function initTracing() {
  if (tracingInitialized) return;
  tracingInitialized = true;
}

export function startSpan(
  name: string,
  attributes: Record<string, string | number | boolean> = {},
  incomingTraceId?: string,
): SpanHandle {
  const traceId =
    incomingTraceId && /^[0-9a-f]{32}$/i.test(incomingTraceId)
      ? incomingTraceId.toLowerCase()
      : randomBytes(16).toString('hex');
  const spanId = randomBytes(8).toString('hex');
  const startMs = Date.now();
  const startTimeUnixNano = `${BigInt(startMs) * 1000000n}`;

  return {
    traceId,
    spanId,
    name,
    startTimeUnixNano,
    attributes,
    end(statusCode = 200) {
      if (!otlpEndpoint) return;
      const endTimeUnixNano = `${BigInt(Date.now()) * 1000000n}`;
      const payload = {
        resourceSpans: [
          {
            resource: {
              attributes: [
                { key: 'service.name', value: { stringValue: serviceName } },
              ],
            },
            scopeSpans: [
              {
                scope: { name: 'busflow-http' },
                spans: [
                  {
                    traceId,
                    spanId,
                    name,
                    kind: 2,
                    startTimeUnixNano,
                    endTimeUnixNano,
                    attributes: [
                      ...Object.entries(attributes).map(([key, value]) => ({
                        key,
                        value:
                          typeof value === 'number'
                            ? { intValue: String(Math.trunc(value)) }
                            : typeof value === 'boolean'
                              ? { boolValue: value }
                              : { stringValue: String(value) },
                      })),
                      { key: 'http.status_code', value: { intValue: String(statusCode) } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      };

      const url = `${otlpEndpoint.replace(/\/$/, '')}/v1/traces`;
      fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(1000),
      }).catch(() => undefined);
    },
  };
}
