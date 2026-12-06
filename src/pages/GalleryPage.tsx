import { useEffect, useMemo } from "react";
import { parseGallerySource } from "../drive/url";
import { GallerySkeleton } from "../gallery/GallerySkeleton";
import { GalleryView } from "../gallery/GalleryView";
import { useGallery } from "../gallery/useGallery";
import { linkButton, MessagePage } from "./MessagePage";

const home = import.meta.env.BASE_URL;

export function GalleryPage() {
  const source = useMemo(() => parseGallerySource(window.location.search), []);
  const state = useGallery(source);

  useEffect(() => {
    if (state.status !== "ready") return;
    const { config, configWarnings } = state.gallery;
    document.title = config.title || state.gallery.folderName;
    document.body.style.background = config.appearance.backgroundColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", config.appearance.backgroundColor);
    if (configWarnings.length) console.warn("Gallery configuration warnings:\n" + configWarnings.join("\n"));
  }, [state]);

  if (!source) {
    return (
      <MessagePage
        title="Gallery link incomplete"
        actions={
          <a className={linkButton} href={home}>
            Go to the start page
          </a>
        }
      >
        This link does not contain a valid gallery folder. Ask the sender for the complete link.
      </MessagePage>
    );
  }
  if (state.status === "loading" || state.status === "idle") return <GallerySkeleton />;
  if (state.status === "error") {
    return (
      <MessagePage
        title="This gallery could not be opened"
        actions={
          <>
            {state.error.retryable && (
              <button type="button" className={linkButton} onClick={state.reload}>
                Try again
              </button>
            )}
            <a className={linkButton} href={home}>
              Start page
            </a>
          </>
        }
      >
        {state.error.friendlyMessage}
      </MessagePage>
    );
  }
  return <GalleryView gallery={state.gallery} config={state.gallery.config} viewport={{ vh: "1svh", heightPx: window.innerHeight }} />;
}
