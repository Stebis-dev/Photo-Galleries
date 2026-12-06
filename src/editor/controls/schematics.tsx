import type { CoverStyle, LayoutName, TextPosition } from "../../config/types";

/** Tiny schematic drawings for option cards. Purely decorative. */

const IMG = "#a8a29e";
const TXT = "#57534e";
const BG = "#f5f5f4";

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 60 40" className="block h-auto w-full" aria-hidden="true">
      <rect width="60" height="40" fill={BG} />
      {children}
    </svg>
  );
}

const r = (x: number, y: number, w: number, h: number, fill = IMG) => <rect x={x} y={y} width={w} height={h} fill={fill} />;

export const LAYOUT_SCHEMATICS: Record<LayoutName, React.ReactNode> = {
  masonry: (
    <Svg>
      {r(5, 5, 15, 12)}
      {r(5, 19, 15, 17)}
      {r(22.5, 5, 15, 20)}
      {r(22.5, 27, 15, 9)}
      {r(40, 5, 15, 9)}
      {r(40, 16, 15, 20)}
    </Svg>
  ),
  grid: (
    <Svg>
      {[0, 1, 2].map((c) => [0, 1].map((row) => <rect key={`${c}${row}`} x={6 + c * 17} y={4 + row * 17} width={14} height={14} fill={IMG} />))}
    </Svg>
  ),
  justified: (
    <Svg>
      {r(5, 5, 22, 9)}
      {r(29, 5, 10, 9)}
      {r(41, 5, 14, 9)}
      {r(5, 16, 12, 9)}
      {r(19, 16, 24, 9)}
      {r(45, 16, 10, 9)}
      {r(5, 27, 18, 9)}
      {r(25, 27, 30, 9)}
    </Svg>
  ),
  editorial: (
    <Svg>
      {r(5, 4, 50, 14)}
      {r(5, 21, 22, 15)}
      {r(30, 21, 25, 9)}
      {r(36, 32, 19, 6)}
    </Svg>
  ),
  single: (
    <Svg>
      {r(17, 4, 26, 16)}
      {r(17, 23, 26, 14)}
    </Svg>
  ),
  cinematic: (
    <Svg>
      {r(0, 5, 60, 13)}
      {r(0, 21, 19, 13)}
      {r(20.5, 21, 19, 13)}
      {r(41, 21, 19, 13)}
    </Svg>
  ),
};

const lines = (x: number, y: number, w: number, align: "left" | "center" = "center", dark = TXT) => {
  const off = align === "center" ? (w - w * 0.6) / 2 : 0;
  return (
    <>
      <rect x={x} y={y} width={w} height={2.6} rx={1} fill={dark} />
      <rect x={x + off} y={y + 4.5} width={w * 0.6} height={1.6} rx={0.8} fill={dark} opacity={0.6} />
    </>
  );
};

export const COVER_SCHEMATICS: Record<CoverStyle, React.ReactNode> = {
  fullscreen: (
    <Svg>
      {r(0, 0, 60, 40)}
      {lines(18, 26, 24, "center", "#fff")}
    </Svg>
  ),
  banner: (
    <Svg>
      {r(0, 0, 60, 22)}
      {lines(18, 9, 24, "center", "#fff")}
      {r(5, 26, 15, 10, "#d6d3d1")}
      {r(22.5, 26, 15, 10, "#d6d3d1")}
      {r(40, 26, 15, 10, "#d6d3d1")}
    </Svg>
  ),
  framed: (
    <Svg>
      {r(7, 4, 46, 22)}
      {lines(18, 30, 24)}
    </Svg>
  ),
  split: (
    <Svg>
      {r(0, 0, 32, 40)}
      {lines(37, 17, 18, "left")}
    </Svg>
  ),
  minimal: (
    <Svg>
      {lines(18, 6, 24)}
      {r(7, 17, 46, 19)}
    </Svg>
  ),
  none: (
    <Svg>
      {lines(14, 10, 32)}
      {r(5, 22, 15, 14, "#d6d3d1")}
      {r(22.5, 22, 15, 14, "#d6d3d1")}
      {r(40, 22, 15, 14, "#d6d3d1")}
    </Svg>
  ),
};

/** 3×3 picker for the cover text position. */
export function PositionPicker({ value, onChange }: { value: TextPosition; onChange: (value: TextPosition) => void }) {
  const rows = ["top", "center", "bottom"] as const;
  const cols = ["left", "center", "right"] as const;
  return (
    <div role="radiogroup" aria-label="Text position" className="grid w-[132px] grid-cols-3 gap-1 rounded-md border border-stone-300 bg-stone-100 p-1">
      {rows.flatMap((row) =>
        cols.map((col) => {
          const position = `${row}-${col}` as TextPosition;
          const selected = position === value;
          return (
            <button
              key={position}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={position.replace("-", " ")}
              title={position.replace("-", " ")}
              onClick={() => onChange(position)}
              className={`grid h-8 place-items-center rounded transition ${selected ? "bg-stone-900" : "bg-white hover:bg-stone-200"}`}
            >
              <span className={`block h-1 w-4 rounded-full ${selected ? "bg-white" : "bg-stone-300"}`} />
            </button>
          );
        }),
      )}
    </div>
  );
}
