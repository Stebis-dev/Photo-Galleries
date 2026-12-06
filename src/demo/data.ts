import { createDefaultConfig, THEME_PRESETS } from "../config/defaults";
import type { GalleryConfig } from "../config/types";
import { mergeConfig } from "../config/validate";
import type { DeepPartial } from "../config/types";

/**
 * Demo galleries.
 *
 * Photographs are served by Lorem Picsum (https://picsum.photos), which hosts
 * images from Unsplash published under the Unsplash License (free to use,
 * no permission needed). Each photo keeps its author credit and source link.
 * Picsum crops renditions on the fly, which lets the demo exercise the same
 * "thumbnail vs. full-size" code paths as Google Drive.
 */

export type Aspect = "3:2" | "2:3" | "4:5" | "5:4" | "4:3" | "3:4" | "1:1" | "16:9";

export interface DemoPhotoSpec {
  picsumId: number;
  name: string;
  aspect: Aspect;
  author: string;
  url: string;
}

export interface DemoGallerySpec {
  id: string;
  title: string;
  blurb: string;
  photos: DemoPhotoSpec[];
  config: GalleryConfig;
  /** Base capture date for generated timestamps. */
  date: string;
}

const p = (picsumId: number, name: string, aspect: Aspect, author: string, url: string): DemoPhotoSpec => ({
  picsumId,
  name,
  aspect,
  author,
  url,
});

const build = (patch: DeepPartial<GalleryConfig>): GalleryConfig => mergeConfig(createDefaultConfig(), patch).config;

const coastalPhotos: DemoPhotoSpec[] = [
  p(1001, "DSC_0412.jpg", "3:2", "Danielle MacInnes", "https://unsplash.com/photos/1DkWWN1dr-s"),
  p(1015, "DSC_0418.jpg", "2:3", "Alexey Topolyanskiy", "https://unsplash.com/photos/-oWyJoSqBRM"),
  p(1050, "DSC_0421.jpg", "3:2", "Joseph Barrientos", "https://unsplash.com/photos/xcC5ozHk_N8"),
  p(1053, "DSC_0427.jpg", "4:5", "Anna Popović", "https://unsplash.com/photos/x7HJdJZqplo"),
  p(1055, "DSC_0433.jpg", "3:2", "Neil Thomas", "https://unsplash.com/photos/12rzbJhQ89E"),
  p(13, "DSC_0436.jpg", "2:3", "Paul Jarvis", "https://unsplash.com/photos/3MtiSMdnoCo"),
  p(14, "DSC_0440.jpg", "3:2", "Paul Jarvis", "https://unsplash.com/photos/IQ1kOQTJrOQ"),
  p(16, "DSC_0445.jpg", "4:5", "Paul Jarvis", "https://unsplash.com/photos/gkT4FfgHO5o"),
  p(37, "DSC_0451.jpg", "3:2", "Austin Neill", "https://unsplash.com/photos/erTjj730fMk"),
  p(46, "DSC_0456.jpg", "1:1", "Jeffrey Kam", "https://unsplash.com/photos/Nzw3HHsNHYU"),
  p(47, "DSC_0460.jpg", "3:2", "Christopher Sardegna", "https://unsplash.com/photos/uDUiRS8YroY"),
  p(51, "DSC_0466.jpg", "2:3", "Ireneuilia", "https://unsplash.com/photos/knYQ6arClBE"),
  p(74, "DSC_0471.jpg", "3:2", "Isaak Dury", "https://unsplash.com/photos/YhZbnxqtooM"),
  p(77, "DSC_0477.jpg", "4:5", "May Pamintuan", "https://unsplash.com/photos/j9nfqTi5T5o"),
  p(100, "DSC_0482.jpg", "3:2", "Tina Rataj", "https://unsplash.com/photos/pwaaqfoMibI"),
  p(124, "DSC_0488.jpg", "2:3", "Anton Sulsky", "https://unsplash.com/photos/fj0tFloTPGQ"),
  p(147, "DSC_0493.jpg", "1:1", "Kundan Ramisetti", "https://unsplash.com/photos/OODWPtfXAF0"),
  p(154, "DSC_0497.jpg", "3:2", "Christopher Sardegna", "https://unsplash.com/photos/x_jTtMOOMd4"),
  p(199, "DSC_0502.jpg", "4:5", "Beto Galetto", "https://unsplash.com/photos/RL0l7Zk5PxU"),
  p(1011, "DSC_0508.jpg", "3:2", "Roberto Nickson", "https://unsplash.com/photos/7BjmDICVloE"),
  p(1005, "DSC_0513.jpg", "2:3", "Matthew Wiebe", "https://unsplash.com/photos/tBtuxtLvAZs"),
  p(1061, "DSC_0517.jpg", "3:2", "Rob Bye", "https://unsplash.com/photos/Kc7xqFTtcc4"),
  p(1019, "DSC_0522.jpg", "4:5", "Patrick Fore", "https://unsplash.com/photos/V6s1cmE39XM"),
  p(1041, "DSC_0528.jpg", "16:9", "Tim Marshall", "https://unsplash.com/photos/yEOCA6oiVqg"),
];

const mountainPhotos: DemoPhotoSpec[] = [
  p(1036, "IMG_2201.jpg", "3:2", "Wolfgang Lutz", "https://unsplash.com/photos/yOujaSETXlo"),
  p(1043, "IMG_2204.jpg", "3:2", "Christian Joudrey", "https://unsplash.com/photos/mWRR1xj95hg"),
  p(1016, "IMG_2209.jpg", "2:3", "Philippe Wuyts", "https://unsplash.com/photos/_h7aBovKia4"),
  p(1018, "IMG_2213.jpg", "2:3", "Andrew Ridley", "https://unsplash.com/photos/Kt5hRENuotI"),
  p(1039, "IMG_2218.jpg", "3:2", "Andrew Coelho", "https://unsplash.com/photos/VB-w_3dnyvI"),
  p(1044, "IMG_2224.jpg", "3:2", "Steve Carter", "https://unsplash.com/photos/Ixp4YhCKZkI"),
  p(1022, "IMG_2229.jpg", "4:5", "Vashishtha Jogi", "https://unsplash.com/photos/bClr95glx6k"),
  p(1035, "IMG_2233.jpg", "4:5", "Jared Erondu", "https://unsplash.com/photos/j4PaE7E2_Ws"),
  p(1037, "IMG_2240.jpg", "16:9", "Jordan McQueen", "https://unsplash.com/photos/93g2k8D1Mi8"),
  p(1040, "IMG_2246.jpg", "3:2", "Rachel Davis", "https://unsplash.com/photos/tn2rBnvIl9I"),
  p(29, "IMG_2251.jpg", "2:3", "Go Wild", "https://unsplash.com/photos/V0yAek6BgGk"),
  p(10, "IMG_2257.jpg", "2:3", "Paul Jarvis", "https://unsplash.com/photos/6J--NXulQCs"),
  p(28, "IMG_2262.jpg", "3:2", "Jerry Adney", "https://unsplash.com/photos/_WiFMBRT7Aw"),
  p(1003, "IMG_2268.jpg", "2:3", "E+N Photographies", "https://unsplash.com/photos/GYumuBnTqKc"),
  p(1020, "IMG_2271.jpg", "3:2", "Adam Willoughby-Knox", "https://unsplash.com/photos/_snqARKTgoc"),
  p(177, "IMG_2277.jpg", "4:5", "Danka & Peter", "https://unsplash.com/photos/tvicgTdh7Fg"),
  p(1023, "IMG_2280.jpg", "16:9", "William Hook", "https://unsplash.com/photos/93Ep1dhTd2s"),
  p(1028, "IMG_2286.jpg", "3:2", "Dikaseva", "https://unsplash.com/photos/zvf7cZ0PC20"),
];

const morningPhotos: DemoPhotoSpec[] = [
  p(1010, "slow-morning-01.jpg", "3:2", "Samantha Sophia", "https://unsplash.com/photos/NaWKMlp3tVs"),
  p(1060, "slow-morning-02.jpg", "2:3", "Karl Fredrickson", "https://unsplash.com/photos/TYIzeCiZ_60"),
  p(1080, "slow-morning-03.jpg", "1:1", "veeterzy", "https://unsplash.com/photos/OJJIaFZOeX4"),
  p(1062, "slow-morning-04.jpg", "3:2", "Matthew Wiebe", "https://unsplash.com/photos/2Ts5HnA67k8"),
  p(1025, "slow-morning-05.jpg", "4:5", "Matthew Wiebe", "https://unsplash.com/photos/U5rMrSI7Pn4"),
  p(25, "slow-morning-06.jpg", "3:2", "Alejandro Escamilla", "https://unsplash.com/photos/Iuq0EL4EINY"),
  p(30, "slow-morning-07.jpg", "4:3", "Shyamanta Baruah", "https://unsplash.com/photos/aeVA-j1y2BY"),
  p(63, "slow-morning-08.jpg", "16:9", "Justin Leibow", "https://unsplash.com/photos/ZJsseAxEcqM"),
  p(64, "slow-morning-09.jpg", "2:3", "Alexander Shustov", "https://unsplash.com/photos/AHBiSKaENwc"),
  p(65, "slow-morning-10.jpg", "3:2", "Alexander Shustov", "https://unsplash.com/photos/2FrX56QL7P8"),
  p(75, "slow-morning-11.jpg", "2:3", "Jassy Onyae", "https://unsplash.com/photos/1gBUXhf0PtA"),
  p(76, "slow-morning-12.jpg", "3:2", "Alexander Shustov", "https://unsplash.com/photos/OxzhYtL-00Y"),
  p(1027, "slow-morning-13.jpg", "2:3", "Roksolana Zasiadko", "https://unsplash.com/photos/LyeduBb2Auk"),
  p(1008, "slow-morning-14.jpg", "3:2", "Benjamin Combs", "https://unsplash.com/photos/5L4XAgMSno0"),
  p(1009, "slow-morning-15.jpg", "2:3", "Christopher Campbell", "https://unsplash.com/photos/CMWRIzyMKZk"),
  p(996, "slow-morning-16.jpg", "3:2", "Léa Dubedout", "https://unsplash.com/photos/N6STB5KbRUU"),
  p(1006, "slow-morning-17.jpg", "3:2", "Vladimir Kudinov", "https://unsplash.com/photos/-wWRHIUklxM"),
  p(1012, "slow-morning-18.jpg", "4:5", "Scott Webb", "https://unsplash.com/photos/uAgLGG1WBd4"),
  p(102, "slow-morning-19.jpg", "3:2", "Ben Moore", "https://unsplash.com/photos/pJILiyPdrXI"),
  p(106, "slow-morning-20.jpg", "1:1", "Arvee Marie", "https://unsplash.com/photos/YnfGtpt2gf4"),
  p(152, "slow-morning-21.jpg", "3:2", "Steven Spassov", "https://unsplash.com/photos/tVIqMgGlAG0"),
  p(167, "slow-morning-22.jpg", "4:5", "petradr", "https://unsplash.com/photos/WqK_xV_hbug"),
  p(169, "slow-morning-23.jpg", "3:2", "Noel Lopez", "https://unsplash.com/photos/BjelfpszQDw"),
  p(1047, "slow-morning-24.jpg", "2:3", "sergee bee", "https://unsplash.com/photos/bIQiMWxX_WU"),
  p(1065, "slow-morning-25.jpg", "2:3", "Bertrand Zuchuat", "https://unsplash.com/photos/Uax2bg5EizU"),
];

export const DEMO_GALLERIES: DemoGallerySpec[] = [
  {
    id: "coastal",
    title: "Coastal Light",
    blurb: "Light theme · masonry · fullscreen cover with separate mobile framing",
    date: "2026-08-14T07:30:00",
    photos: coastalPhotos,
    config: build({
      title: "Coastal Light",
      subtitle: "Summer on the Atlantic · August 2026",
      description:
        "A week of early mornings along the coast — low tides, quiet piers and the particular silver light that only shows up before breakfast.",
      photographer: { name: "Unsplash photographers", website: "https://unsplash.com" },
      appearance: { theme: "light", headingFont: "Cormorant Garamond", bodyFont: "Inter" },
      gallery: { layout: "masonry", columns: { desktop: 3, tablet: 2, mobile: 1 }, gap: 14, maxWidth: 1500 },
      cover: {
        fileId: "demo-coastal-1001",
        style: "fullscreen",
        overlay: { color: "#0b1a24", opacity: 0.22 },
        text: { position: "bottom-left", align: "left", color: "#ffffff", fontSize: 76, showPhotographer: true },
        framing: {
          desktop: { x: 0.5, y: 0.55, zoom: 1, height: 100 },
          tablet: { x: 0.78, y: 0.5, zoom: 1, height: 88 },
          // A portrait phone shows only a narrow slice of the landscape photo,
          // so the mobile crop is moved onto the walking figure.
          mobile: { x: 0.9, y: 0.55, zoom: 1.1, height: 92 },
        },
        showScrollIndicator: true,
      },
      features: { downloads: true, downloadAll: true, fullscreen: true },
    }),
  },
  {
    id: "mountains",
    title: "Into the Mountains",
    blurb: "Dark theme · editorial storytelling · banner cover",
    date: "2026-10-02T06:10:00",
    photos: mountainPhotos,
    config: build({
      title: "Into the Mountains",
      subtitle: "Ten days, four valleys, one very old tent",
      description:
        "Notes from an autumn traverse. Snow arrived early, the rivers ran loud, and most mornings started above the clouds.",
      photographer: { name: "Unsplash photographers", website: "https://unsplash.com" },
      appearance: {
        theme: "dark",
        backgroundColor: THEME_PRESETS.dark.backgroundColor,
        textColor: THEME_PRESETS.dark.textColor,
        headingFont: "Playfair Display",
        bodyFont: "DM Sans",
      },
      gallery: { layout: "editorial", gap: 16, maxWidth: 1400, sortBy: "dateTaken" },
      cover: {
        fileId: "demo-mountains-1036",
        style: "banner",
        overlay: { color: "#000000", opacity: 0.35 },
        text: { position: "center-center", align: "center", color: "#ffffff", fontSize: 72, uppercase: true, showPhotographer: false },
        framing: {
          desktop: { x: 0.5, y: 0.62, zoom: 1.1, height: 70 },
          tablet: { x: 0.5, y: 0.6, zoom: 1, height: 58 },
          mobile: { x: 0.42, y: 0.55, zoom: 1, height: 60 },
        },
        showScrollIndicator: false,
      },
    }),
  },
  {
    id: "mornings",
    title: "Slow Mornings",
    blurb: "Warm theme · justified rows · split cover",
    date: "2026-11-21T08:45:00",
    photos: morningPhotos,
    config: build({
      title: "Slow Mornings",
      subtitle: "A small series about coffee, books and staying in",
      description: "Photographed over a handful of slow November weekends.",
      photographer: { name: "Unsplash photographers", website: "https://unsplash.com" },
      appearance: {
        theme: "warm",
        backgroundColor: THEME_PRESETS.warm.backgroundColor,
        textColor: THEME_PRESETS.warm.textColor,
        headingFont: "Fraunces",
        bodyFont: "Jost",
      },
      gallery: { layout: "justified", columns: { desktop: 3, tablet: 2, mobile: 2 }, gap: 10, maxWidth: 1600, showFilenames: false },
      cover: {
        fileId: "demo-mornings-1060",
        style: "split",
        overlay: { color: "#000000", opacity: 0 },
        text: { position: "center-left", align: "left", color: "#3a2f27", fontSize: 64, showPhotographer: true },
        framing: {
          desktop: { x: 0.55, y: 0.5, zoom: 1, height: 86 },
          tablet: { x: 0.55, y: 0.5, zoom: 1, height: 70 },
          mobile: { x: 0.5, y: 0.5, zoom: 1, height: 58 },
        },
        showScrollIndicator: false,
      },
    }),
  },
];

export function getDemoGallery(id: string): DemoGallerySpec | undefined {
  return DEMO_GALLERIES.find((g) => g.id === id);
}
