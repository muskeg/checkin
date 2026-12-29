const recentMeasurements = [];
const MAX_RECENT_MEASUREMENTS = 200;

export function recordMeasurement(source, operation, durationMs) {
  recentMeasurements.push({
    source,
    operation,
    durationMs: Math.max(0, Math.round(durationMs)),
    measuredAt: new Date().toISOString(),
  });
  if (recentMeasurements.length > MAX_RECENT_MEASUREMENTS) {
    recentMeasurements.splice(0, recentMeasurements.length - MAX_RECENT_MEASUREMENTS);
  }
}

export async function measure(operation, action, source = "server") {
  const startedAt = performance.now();
  try {
    return await action();
  } finally {
    recordMeasurement(source, operation, performance.now() - startedAt);
  }
}

export function measurements() {
  return structuredClone(recentMeasurements);
}

export function timingHeader(source, durationMs) {
  return `${source.replaceAll(/[^a-z0-9_-]/gi, "-")};dur=${Math.max(0, durationMs).toFixed(1)}`;
}
