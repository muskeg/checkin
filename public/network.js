const DEFAULT_TIMEOUT_MS = 15_000;
const recentMeasurements = [];
const MAX_RECENT_MEASUREMENTS = 100;

export function recordPerformance(name, source, durationMs) {
  recentMeasurements.push({
    name,
    source,
    durationMs: Math.max(0, Math.round(durationMs)),
    measuredAt: new Date().toISOString(),
  });
  if (recentMeasurements.length > MAX_RECENT_MEASUREMENTS) recentMeasurements.shift();
    window.dispatchEvent(new CustomEvent("checkin:performance", {
    detail: recentMeasurements.at(-1),
  }));
}

export async function requestJson(
  input,
  options = {},
  {
    name = "request",
    slowAfterMs = 1000,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    onSlow = () => {},
  } = {},
) {
  const controller = new AbortController();
  const forwardedSignal = options.signal;
  const abort = () => controller.abort(forwardedSignal?.reason);
  forwardedSignal?.addEventListener("abort", abort, { once: true });
  if (forwardedSignal?.aborted) abort();

  const startedAt = performance.now();
  const slowTimer = window.setTimeout(() => onSlow(performance.now() - startedAt), slowAfterMs);
  const timeoutTimer = window.setTimeout(() => controller.abort(new DOMException(
    "The request took too long. You can retry when the connection is available.",
    "TimeoutError",
  )), timeoutMs);
  try {
    const response = await fetch(input, { ...options, signal: controller.signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
    recordPerformance(name, "server", performance.now() - startedAt);
    return { response, result };
  } catch (error) {
    if (error.name === "AbortError" && forwardedSignal?.aborted) throw error;
    recordPerformance(`${name}:error`, "server", performance.now() - startedAt);
    if (error.name === "AbortError" || error.name === "TimeoutError") {
      throw new Error("The request timed out. Check the connection and try again.");
    }
    throw error;
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(timeoutTimer);
    forwardedSignal?.removeEventListener("abort", abort);
  }
}

export function performanceMeasurements() {
  return structuredClone(recentMeasurements);
}

if (typeof window !== "undefined") {
  window.checkinPerformance = Object.freeze({
    measurements: performanceMeasurements,
  });
}
