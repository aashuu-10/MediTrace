const COLORS = {
  GREEN: { color: "#1b8a3a", bg: "#e8f7ed" },
  AMBER: { color: "#b87503", bg: "#fff6e0" },
  RED: { color: "#c0152b", bg: "#fdeaec" },
};

const ICONS = { pass: "✅", warn: "⚠️", fail: "❌", skip: "⏭️" };

export default function ResultCard({ r, t }) {
  const c = COLORS[r.verdict] || COLORS.AMBER;

  return (
    <section
      className="card result"
      style={{ borderColor: c.color, background: c.bg }}
    >
      <h2 style={{ color: c.color }}>
        {r.verdict}: {t.verdict[r.verdict]}
      </h2>
      <p className="summary">{r.summary}</p>

      {!r.offline && (
        <div className="score">
          {t.trust}: <b>{r.score}/100</b>
          <div className="bar">
            <div style={{ width: `${r.score}%`, background: c.color }} />
          </div>
        </div>
      )}

      {r.product && (
        <p className="meta">
          {r.product} · {t.batch} {r.batch}
        </p>
      )}

      {r.layers?.length > 0 && (
        <>
          <h3>{t.checks}</h3>
          <ul className="layers">
            {r.layers.map((l) => (
              <li key={l.id}>
                {ICONS[l.status]} <b>{t.layerNames[l.id] || l.name}</b>: {l.detail}
              </li>
            ))}
          </ul>
        </>
      )}

      {r.journey?.length > 0 && (
        <>
          <h3>{t.journey}</h3>
          <ol className="journey">
            {r.journey.map((j, i) => (
              <li key={i}>
                <b>{t.steps[j.step] || j.step}</b>: {j.location}
                <br />
                <span className="meta">{new Date(j.time).toLocaleString()}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      {r.offline && <p className="note">{t.offlineNote}</p>}
    </section>
  );
}