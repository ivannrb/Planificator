export function Logo({ big }: { big?: boolean }) {
  return (
    <span className={`logo${big ? ' big' : ''}`}>
      <svg viewBox="0 0 40 28" aria-hidden="true">
        <path d="M4 0h32a4 4 0 0 1 4 4v6a4 4 0 0 0 0 8v6a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-6a4 4 0 0 0 0-8V4a4 4 0 0 1 4-4z" fill="var(--sun)" />
        <path d="M28 4v20" stroke="var(--sun-ink)" strokeWidth="2" strokeDasharray="2 3" />
        <path d="M9 18l6-8 5 5 3-3" stroke="var(--sun-ink)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Planificator</span>
    </span>
  );
}
