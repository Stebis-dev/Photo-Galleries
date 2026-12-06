import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { SmartImage } from "../gallery/SmartImage";
import { sortPhotos } from "../sources/photos";
import type { GalleryPhoto } from "../sources/types";

/** Thumbnail grid for choosing the cover photograph. */
export function CoverPicker({ photos, selectedId, onSelect }: { photos: GalleryPhoto[]; selectedId: string; onSelect: (photo: GalleryPhoto) => void }) {
  const [query, setQuery] = useState("");
  const sorted = useMemo(() => sortPhotos(photos, "name", "asc"), [photos]);
  const filtered = query ? sorted.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())) : sorted;

  return (
    <div>
      {photos.length > 12 && (
        <div className="relative mb-2">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-stone-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${photos.length} photos`}
            aria-label="Search photos by filename"
            className="w-full rounded-md border border-stone-300 bg-white py-1.5 pr-2 pl-8 text-sm outline-none focus:border-stone-500"
          />
        </div>
      )}
      <div role="listbox" aria-label="Cover photo" className="grid max-h-72 grid-cols-4 gap-1.5 overflow-y-auto rounded-md border border-stone-200 bg-stone-50 p-1.5">
        {filtered.map((photo) => {
          const selected = photo.id === selectedId;
          return (
            <button
              key={photo.id}
              type="button"
              role="option"
              aria-selected={selected}
              title={photo.name}
              onClick={() => onSelect(photo)}
              className={`relative aspect-square overflow-hidden rounded bg-stone-200 outline-offset-1 transition ${
                selected ? "ring-2 ring-stone-900 ring-offset-1" : "hover:opacity-85"
              }`}
            >
              <SmartImage photo={photo} edge={240} alt={photo.name} className="absolute inset-0 h-full w-full object-cover" />
              {selected && (
                <span className="absolute top-1 right-1 grid h-4 w-4 place-items-center rounded-full bg-stone-900 text-white">
                  <Check size={11} aria-hidden />
                </span>
              )}
            </button>
          );
        })}
        {filtered.length === 0 && <p className="col-span-4 py-6 text-center text-xs text-stone-500">No photos match.</p>}
      </div>
    </div>
  );
}
