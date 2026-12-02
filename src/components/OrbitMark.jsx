export default function OrbitMark() {
  return (
    <svg viewBox="0 0 40 40" className="orbit-mark" aria-hidden="true">
      <defs>
        <linearGradient id="orbit-mark-stroke" x1="7" y1="31" x2="31" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#31DDF5" />
          <stop offset="1" stopColor="#FFB547" />
        </linearGradient>
        <filter id="orbit-mark-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="1.8" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <circle cx="20" cy="20" r="13.5" fill="#0B0D14" stroke="rgba(255,255,255,.12)" />
      <path d="M7.2 25.9a15.7 8.2-36 1 1 5.2 5.2" fill="none" stroke="url(#orbit-mark-stroke)" strokeWidth="1.8" strokeLinecap="round" filter="url(#orbit-mark-glow)" />
      <circle cx="29.5" cy="10.5" r="2.6" fill="#47DDF1" filter="url(#orbit-mark-glow)" />
      <path d="M11 25.7a10.7 5.2-36 0 0 8.2 4.3" fill="none" stroke="#FFB547" strokeWidth="1.2" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}
