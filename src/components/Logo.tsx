export function Logo({ big }: { big?: boolean }) {
  return (
    <span className={`logo${big ? ' big' : ''}`}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--brand)" />
        <path d="M9 23c3-1 4-4 7-4s4 3 7 2" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeDasharray="0.1 4.2" />
        <path d="M22 7.5c-2.5 0-4.4 1.9-4.4 4.3 0 3.1 4.4 7.2 4.4 7.2s4.4-4.1 4.4-7.2c0-2.4-1.9-4.3-4.4-4.3z" fill="var(--accent)" />
        <circle cx="22" cy="11.8" r="1.6" fill="#fff" />
        <circle cx="9" cy="23" r="2.2" fill="#fff" />
      </svg>
      <span>Planificator</span>
    </span>
  );
}
