export default function StatCard({ label, value, accent = 'aqua' }) {
  return (
    <article className={`stat-card accent-${accent}`}>
      <p>{label}</p>
      <h3>{value}</h3>
    </article>
  );
}
