import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "../styles/base.css";
import "../styles/gallery.css";
import { EditorPage } from "../editor/EditorPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EditorPage />
  </StrictMode>,
);
