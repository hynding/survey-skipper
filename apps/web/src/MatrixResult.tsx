import type { Question, QuestionStats, RowStats } from 'survey-skipper';
import { valueKey } from 'survey-skipper';

/**
 * A matrix question's results. A rating grid on an ordered scale (three or more columns, one pick per row) is drawn
 * as a diverging stacked bar per row, centred on the scale's middle, with the mean, top-two share and opt-out count
 * beside it. Other grids get a table of counts shaded by size. Both have the numbers in text, so color is never the
 * only way to read them.
 */
export function MatrixResult({ question, stats }: { question: Question; stats: QuestionStats }) {
  const rows = (question.rows ?? []).map((r) => ({ key: valueKey(r.value), label: r.text ?? valueKey(r.value) }));
  const columns = question.answers.map((a) => ({ key: valueKey(a.value), label: a.text ?? valueKey(a.value), optOut: a.optOut === true }));
  const scale = columns.filter((c) => !c.optOut);
  const optOut = columns.filter((c) => c.optOut);
  const rowStats = stats.rows ?? {};
  const shownRows = rows.length > 0 ? rows : Object.keys(rowStats).map((key) => ({ key, label: key }));
  const ordered = (question.cell ?? 'radio') !== 'checkbox' && question.cell !== 'text' && question.cell !== 'number' && scale.length >= 3;

  if (question.cell === 'text' || question.cell === 'number') {
    return (
      <p className="meta">
        {shownRows.map((r) => `${r.label}: ${String(rowStats[r.key]?.answered ?? 0)}`).join(' · ')}. The answers are in the CSV.
      </p>
    );
  }
  if (ordered) {
    const colors = divergingColors(scale.length);
    return (
      <div className="likert">
        <ul className="likert-legend" aria-label="Scale">
          {scale.map((c, i) => (
            <li key={c.key}>
              <span className="swatch" style={{ background: colors[i] }} aria-hidden="true" />
              {c.label}
            </li>
          ))}
        </ul>
        <table className="likert-rows" aria-label={`Answers to ${question.text ?? String(question.id)} by row`}>
          <tbody>
            {shownRows.map((r) => {
              const rs: RowStats | undefined = rowStats[r.key];
              const counted = scale.reduce((n, c) => n + (rs?.distribution[c.key] ?? 0), 0);
              const shares = scale.map((c) => (counted === 0 ? 0 : (rs?.distribution[c.key] ?? 0) / counted));
              const mid = (scale.length - 1) / 2;
              const below = shares.reduce((n, share, i) => n + (i < Math.floor(mid) || (i < mid && scale.length % 2 === 0) ? share : 0), 0);
              const neutral = scale.length % 2 === 1 ? (shares[mid] ?? 0) : 0;
              let left = 50 - (below + neutral / 2) * 50;
              const out = optOut.reduce((n, c) => n + (rs?.distribution[c.key] ?? 0), 0);
              return (
                <tr key={r.key}>
                  <th scope="row">{r.label}</th>
                  <td className="likert-cell">
                    <div className="likert-track">
                      <span className="likert-center" aria-hidden="true" />
                      {scale.map((c, i) => {
                        const width = (shares[i] ?? 0) * 50;
                        const segment = (
                          <span
                            key={c.key}
                            className="likert-segment"
                            style={{ left: `${String(left)}%`, width: `${String(width)}%`, background: colors[i] }}
                            title={`${r.label}, ${c.label}: ${String(rs?.distribution[c.key] ?? 0)} (${percent(shares[i] ?? 0)})`}
                          />
                        );
                        left += width;
                        return width > 0 ? segment : null;
                      })}
                    </div>
                  </td>
                  <td className="likert-value">
                    {rs?.mean === undefined ? '–' : `mean ${String(Math.round(rs.mean * 10) / 10)}`}
                    {rs?.topBox === undefined ? null : <small>{` · top 2 ${percent(rs.topBox)}`}</small>}
                    {out > 0 ? <small>{` · ${String(out)} ${optOut[0]?.label ?? 'opted out'}`}</small> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <details className="table-view">
          <summary>Table view</summary>
          <CountTable rows={shownRows} columns={columns} rowStats={rowStats} />
        </details>
      </div>
    );
  }
  return <CountTable rows={shownRows} columns={columns} rowStats={rowStats} shaded />;
}

function CountTable({
  rows,
  columns,
  rowStats,
  shaded = false,
}: {
  rows: { key: string; label: string }[];
  columns: { key: string; label: string }[];
  rowStats: Record<string, RowStats>;
  shaded?: boolean;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => columns.map((c) => rowStats[r.key]?.distribution[c.key] ?? 0)));
  return (
    <div className="count-table-wrap">
      <table className={shaded ? 'count-table shaded' : 'count-table'}>
        <thead>
          <tr>
            <td />
            {columns.map((c) => <th key={c.key} scope="col">{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              {columns.map((c) => {
                const n = rowStats[r.key]?.distribution[c.key] ?? 0;
                return (
                  <td key={c.key} style={shaded && n > 0 ? { background: `color-mix(in srgb, var(--seq) ${String(Math.round(12 + (n / max) * 60))}%, transparent)` } : undefined}>
                    {n}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Red for the low end, gray in the middle, blue for the high end; equal steps on each arm. Exported for tests. */
export function divergingColors(n: number): string[] {
  const low = ['var(--div-low-2)', 'var(--div-low-1)', 'var(--div-low-0)'];
  const high = ['var(--div-high-0)', 'var(--div-high-1)', 'var(--div-high-2)'];
  const arm = Math.floor(n / 2);
  const pick = (ramp: string[], i: number) => ramp[Math.round((i * (ramp.length - 1)) / Math.max(1, arm - 1))] ?? ramp[0] ?? '';
  const left = Array.from({ length: arm }, (_, i) => pick(low, i));
  const right = Array.from({ length: arm }, (_, i) => pick(high, i));
  return [...left, ...(n % 2 === 1 ? ['var(--div-mid)'] : []), ...right];
}

function percent(n: number): string {
  return `${String(Math.round(n * 100))}%`;
}
