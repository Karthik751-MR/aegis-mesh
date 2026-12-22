// Isometric mesh with three linked planes, rendered locally at any resolution.
export function Mesh() {
  const ticks = Array.from({ length: 9 }, (_, i) => i * 20 - 80);
  return (
    <svg aria-hidden="true" className="mesh" viewBox="0 0 500 260" fill="none">
      <defs>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r=".8" fill="currentColor" opacity=".38" />
        </pattern>
        <linearGradient id="plane" x2="1" y2="1">
          <stop stopColor="#16dbac" stopOpacity=".29" />
          <stop offset="1" stopColor="#0f829f" stopOpacity=".05" />
        </linearGradient>
      </defs>
      <rect width="500" height="260" fill="url(#dots)" />
      <g transform="translate(262 130)">
        {[1, -1].map((side) => (
          <g
            key={side}
            transform={"scale(" + side + " 1)"}
            stroke="currentColor"
            opacity=".55"
          >
            <path
              d="M0 0 179 -89H238M0 41 178 130M0 0 168 84H224M0 -41 177 47H196L241 25"
              strokeWidth=".8"
            />
            <circle cx="179" cy="-89" r="3" />
            <circle cx="168" cy="84" r="3" />
            <circle cx="196" cy="47" r="2" />
          </g>
        ))}
        {[-120, 0, 120].map((x) => (
          <path
            key={x}
            d={"M" + x + " -95v190"}
            stroke="currentColor"
            opacity=".55"
            strokeDasharray="3 5"
          />
        ))}
        {[42, 0, -42].map((y, i) => (
          <g
            key={y}
            transform={"translate(0 " + y + ")"}
            stroke={i === 0 ? "#22adcd" : "currentColor"}
          >
            <path
              d="M-120 0 0 -60 120 0 0 60Z"
              fill="var(--panel)"
              fillOpacity=".7"
            />
            <path
              d="M-120 0 0 -60 120 0 0 60Z"
              fill="url(#plane)"
              strokeWidth="1.5"
            />
            <g transform="matrix(.75 .375 -.75 .375 0 0)" opacity=".42">
              {ticks.map((n) => (
                <path
                  key={n}
                  strokeWidth=".75"
                  d={"M" + n + " -80v160M-80 " + n + "h160"}
                />
              ))}
            </g>
            {[
              [-120, 0],
              [120, 0],
              [0, 60],
              [0, -60],
              [60, 0],
              [-60, 0],
              [0, 30],
              [0, -30],
              [0, 0],
            ].map(([x, b]) => (
              <circle
                key={x + ":" + b}
                cx={x}
                cy={b}
                r="3.2"
                fill="var(--panel)"
                strokeWidth="1.7"
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
