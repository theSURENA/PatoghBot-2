import { useMemo } from 'react';

interface QrMatrixProps {
  seed: string;
  size?: number;
}

export function QrMatrix({ seed, size = 160 }: QrMatrixProps) {
  const cells = useMemo(() => {
    const dim = 21;
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const grid: boolean[][] = Array.from({ length: dim }, () => Array(dim).fill(false));

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r += 1) {
        for (let c = 0; c < 7; c += 1) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = border || center;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, dim - 7);
    drawFinder(dim - 7, 0);

    for (let r = 0; r < dim; r += 1) {
      for (let c = 0; c < dim; c += 1) {
        const inFinder =
          (r < 8 && c < 8) || (r < 8 && c >= dim - 8) || (r >= dim - 8 && c < 8);
        if (inFinder) continue;
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = (hash >>> 28) % 2 === 0;
      }
    }
    return grid;
  }, [seed]);

  const dim = cells.length;
  const cellSize = 10;
  const view = dim * cellSize;

  return (
    <div className="inline-flex p-3 rounded-[18px] bg-white border border-[var(--border-subtle)]">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${view} ${view}`}
        role="img"
        aria-label="کد QR ورود سریع استریمر"
      >
        <rect width={view} height={view} fill="#FFFFFF" />
        {cells.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <rect
                key={`${r}-${c}`}
                x={c * cellSize}
                y={r * cellSize}
                width={cellSize}
                height={cellSize}
                rx={1.5}
                fill="#0C0A12"
              />
            ) : null
          )
        )}
      </svg>
    </div>
  );
}
