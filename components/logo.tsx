/** The botLane navy orb with its lilac halo and orange node, and the wordmark. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo">
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" fill="none" stroke="#C9BDFF" strokeWidth="2" />
        <circle cx="36.5" cy="13" r="2.6" fill="#FF8A1F" />
        <circle cx="20" cy="20" r="13" fill="#061B31" />
        <rect x="13.5" y="16" width="4" height="7" rx="2" fill="#FFFFFF" />
        <rect x="22.5" y="16" width="4" height="7" rx="2" fill="#C9BDFF" />
      </svg>
      <span className="wordmark">botLane</span>
    </span>
  );
}
