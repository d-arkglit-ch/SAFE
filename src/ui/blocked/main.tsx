import React from "react";
import ReactDOM from "react-dom/client";
import "../../styles/index.css";
import { BlockedApp } from "./BlockedApp";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BlockedApp />
  </React.StrictMode>
);
