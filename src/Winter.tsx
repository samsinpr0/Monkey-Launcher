import { memo } from "react";
export const Winter = memo(function Winter() {
  return (
    <div className="winter-scene" aria-hidden="true">
      <svg
        className="pinewoods"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
      >
        <defs>
          <g id="pine" fill="currentColor">
            <path d="M0 0 -14 30 -8 28 -22 54 -13 51 -32 82 32 82 13 51 22 54 8 28 14 30Z" />
            <path
              fill="#eefaff"
              opacity=".75"
              d="M0 0 -14 30 -2 20 5 25 14 30ZM-8 28 -22 54 -5 42 8 48 0 40ZM-14 53 -32 82 0 62 23 78 0 55Z"
            />
          </g>
        </defs>
        <path
          d="M0 110 Q200 30 540 150 T1140 100 T1600 140 V240H0Z"
          fill="currentColor"
          opacity=".35"
        />
        {Array.from({ length: 40 }, (_, i) => (
          <use
            key={i}
            href="#pine"
            transform={
              "translate(" +
              i * 38 +
              " " +
              (100 + Math.sin(i * 0.34) * 29 - (i % 4) * 15) +
              ") scale(" +
              (1 + (i % 4) * 0.26) +
              ")"
            }
          />
        ))}
        <path
          d="M0 135 Q400 230 800 165 T1450 155V240H0Z"
          fill="currentColor"
        />
      </svg>
      <svg className="garland" viewBox="0 0 600 65">
        {[0, 1, 2].map((i) => (
          <g key={i} transform={"translate(" + i * 200 + " 0)"}>
            <path
              d="M0 -4Q100 66 200 -4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            {Array.from({ length: 7 }, (_, j) => {
              const x = 15 + j * 28.3,
                y = -4 + 140 * (x / 200) * (1 - x / 200),
                c = ["#ff5877", "#ffca50", "#4adaba", "#74caff"][(j + i) % 4];
              return (
                <g
                  key={j}
                  transform={
                    "translate(" + x + " " + y + ") rotate(" + (j - 3) * 8 + ")"
                  }
                >
                  <rect x="-2" width="4" height="6" fill="currentColor" />
                  <ellipse
                    cy="10"
                    rx="4"
                    ry="6"
                    fill={c}
                    style={{
                      filter: "drop-shadow(0 0 5px " + c + ")",
                      animationDelay: -(i + j) * 0.4 + "s",
                    }}
                  />
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      {Array.from({ length: 52 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 101) + "%",
            top: ((i * 73) % 99) + "%",
            animationDuration: 9 + (i % 13) + "s",
            animationDelay: -i * 1.7 + "s",
            width: 2 + (i % 4),
            height: 2 + (i % 4),
          }}
        />
      ))}
    </div>
  );
});
