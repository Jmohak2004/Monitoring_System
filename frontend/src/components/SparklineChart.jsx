/**
 * Pure-SVG line chart. Accepts:
 *   data: [{x: Date|number, y: number}]
 *   width, height, color, fill, showDots, showGrid, showXLabels, showYLabels
 */
export default function SparklineChart({
  data = [],
  width = 400,
  height = 80,
  color = '#6366f1',
  fill = true,
  showDots = false,
  showGrid = false,
  showXLabels = false,
  showYLabels = false,
  strokeWidth = 2,
}) {
  if (!data || data.length < 2) {
    return (
      <svg width={width} height={height}>
        <text x={width / 2} y={height / 2} fill="#64748b" fontSize="12" textAnchor="middle">
          Not enough data
        </text>
      </svg>
    );
  }

  const padL = showYLabels ? 36 : 4;
  const padR = 4;
  const padT = 4;
  const padB = showXLabels ? 20 : 4;
  const W = width - padL - padR;
  const H = height - padT - padB;

  const ys = data.map(d => d.y);
  const xs = data.map(d => (d.x instanceof Date ? d.x.getTime() : d.x));

  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);

  const rangeY = maxY - minY || 1;
  const rangeX = maxX - minX || 1;

  const px = x => padL + ((x - minX) / rangeX) * W;
  const py = y => padT + H - ((y - minY) / rangeY) * H;

  const pts = data.map(d => [
    px(d.x instanceof Date ? d.x.getTime() : d.x),
    py(d.y),
  ]);

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const fillPath = `${linePath} L${pts[pts.length - 1][0].toFixed(1)},${(padT + H).toFixed(1)} L${pts[0][0].toFixed(1)},${(padT + H).toFixed(1)} Z`;

  // Grid lines (4 horizontal)
  const gridLines = showGrid
    ? [0, 0.25, 0.5, 0.75, 1].map(t => ({
        y: padT + H * (1 - t),
        label: (minY + rangeY * t).toFixed(t === Math.floor(t) ? 0 : 1),
      }))
    : [];

  // X-axis labels (first, middle, last)
  const xLabels = showXLabels
    ? [0, Math.floor(data.length / 2), data.length - 1].map(i => ({
        x: pts[i][0],
        label: data[i].x instanceof Date
          ? data[i].x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
          : String(data[i].x),
      }))
    : [];

  const gradId = `grad-${color.replace('#', '')}-${Math.random().toString(36).slice(2, 6)}`;

  return (
    <svg width={width} height={height} style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Grid */}
      {gridLines.map((g, i) => (
        <g key={i}>
          <line x1={padL} y1={g.y} x2={padL + W} y2={g.y} stroke="#2e3347" strokeWidth="1" />
          {showYLabels && (
            <text x={padL - 4} y={g.y + 4} fill="#64748b" fontSize="9" textAnchor="end">
              {g.label}
            </text>
          )}
        </g>
      ))}

      {/* Fill area */}
      {fill && <path d={fillPath} fill={`url(#${gradId})`} />}

      {/* Line */}
      <path d={linePath} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />

      {/* Dots */}
      {showDots && pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="3" fill={color} />
      ))}

      {/* X labels */}
      {xLabels.map((l, i) => (
        <text key={i} x={l.x} y={height - 2} fill="#64748b" fontSize="9" textAnchor="middle">{l.label}</text>
      ))}
    </svg>
  );
}
