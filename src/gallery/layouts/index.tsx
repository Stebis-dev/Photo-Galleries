import type { LayoutName } from "../../config/types";
import { JustifiedLayout } from "./AlbumLayouts";
import { CinematicLayout } from "./CinematicLayout";
import { EditorialLayout } from "./EditorialLayout";
import { GridLayout } from "./GridLayout";
import { MasonryLayout } from "./MasonryLayout";
import { SingleColumnLayout } from "./SingleColumnLayout";
import type { LayoutProps } from "./types";

export const LAYOUT_COMPONENTS: Record<LayoutName, (props: LayoutProps) => React.ReactNode> = {
  masonry: MasonryLayout,
  grid: GridLayout,
  justified: JustifiedLayout,
  editorial: EditorialLayout,
  single: SingleColumnLayout,
  cinematic: CinematicLayout,
};

export const LAYOUT_LABELS: Record<LayoutName, { label: string; hint: string; usesColumns: boolean }> = {
  masonry: { label: "Masonry", hint: "Columns of photos at their natural proportions.", usesColumns: true },
  grid: { label: "Uniform grid", hint: "Equal cells; photos are cropped to fill.", usesColumns: true },
  justified: { label: "Justified rows", hint: "Rows of equal height; columns set the density.", usesColumns: true },
  editorial: { label: "Editorial", hint: "A storytelling rhythm of large, paired and offset images.", usesColumns: false },
  single: { label: "Single column", hint: "One photo at a time, as large as possible.", usesColumns: false },
  cinematic: { label: "Cinematic", hint: "Full-width widescreen bands; portraits share a band.", usesColumns: false },
};

export type { LayoutProps };
