const PROM = import.meta.env.VITE_PROMETHEUS_URL || 'http://localhost:9090';

export async function promQuery(expr) {
  const res = await fetch(
    `${PROM}/api/v1/query?query=${encodeURIComponent(expr)}`
  );
  if (!res.ok) throw new Error(`Prometheus ${res.status}`);
  const { data, status, error } = await res.json();
  if (status !== 'success') throw new Error(error || 'Query failed');
  return data.result; // array of { metric: {}, value: [ts, "val"] }
}

export async function promQueryRange(expr, startMs, endMs, step = '60s') {
  const url =
    `${PROM}/api/v1/query_range` +
    `?query=${encodeURIComponent(expr)}` +
    `&start=${Math.floor(startMs / 1000)}` +
    `&end=${Math.floor(endMs / 1000)}` +
    `&step=${step}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Prometheus ${res.status}`);
  const { data, status, error } = await res.json();
  if (status !== 'success') throw new Error(error || 'Range query failed');
  return data.result; // array of { metric: {}, values: [[ts,"val"],...] }
}

// Pull a single scalar value from an instant query result
export function scalarVal(results, defaultVal = 0) {
  if (!results || results.length === 0) return defaultVal;
  return parseFloat(results[0].value[1]) || defaultVal;
}

// Sum all series values from a vector result
export function sumVals(results) {
  if (!results || results.length === 0) return 0;
  return results.reduce((acc, r) => acc + (parseFloat(r.value[1]) || 0), 0);
}

// Convert a range-query result into [{x: Date, y: number}] for the first series
export function toTimeSeries(rangeResult) {
  if (!rangeResult || rangeResult.length === 0) return [];
  return rangeResult[0].values.map(([ts, val]) => ({
    x: new Date(ts * 1000),
    y: parseFloat(val) || 0,
  }));
}

// Convert vector result to [{label, value, repo}] bar-chart rows
export function toBarData(results, labelKey = 'repo') {
  return results
    .map(r => ({
      label: r.metric[labelKey] || r.metric.instance || 'unknown',
      value: parseFloat(r.value[1]) || 0,
      metric: r.metric,
    }))
    .sort((a, b) => b.value - a.value);
}
