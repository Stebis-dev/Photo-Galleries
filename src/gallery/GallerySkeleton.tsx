/** Neutral loading state shown before the gallery's theme is known. */
export function GallerySkeleton() {
  const heights = [62, 88, 70, 95, 60, 80, 74, 90, 66];
  return (
    <div className="min-h-svh bg-[#faf9f6]" aria-busy="true" aria-label="Loading gallery">
      <div className="skeleton h-[62svh] w-full" />
      <div className="mx-auto max-w-6xl px-4 py-14">
        <div className="skeleton mx-auto mb-12 h-6 w-64 rounded" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {heights.map((h, i) => (
            <div key={i} className="skeleton w-full" style={{ height: `${h * 3}px` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
