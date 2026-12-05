import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./styles/app.css";
import { AppRouter } from "./app/router.js";

// AuthGate sits inside the router root (see app/router.tsx): the API refuses
// every financial route without a session, so no screen mounts before sign-in.
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppRouter />
  </React.StrictMode>,
);
