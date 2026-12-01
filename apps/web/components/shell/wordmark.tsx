export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <defs>
          <linearGradient id="wm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8B5CF6" />
            <stop offset="1" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        {[3, 8, 13, 18].map((x, i) => (
          <rect
            key={x}
            x={x - 1.5}
            y={11 - [4, 9, 6, 3][i]!}
            width="3"
            height={[8, 18, 12, 6][i]}
            rx="1.5"
            fill="url(#wm)"
          />
        ))}
      </svg>
      Stemcraft
    </span>
  );
}
