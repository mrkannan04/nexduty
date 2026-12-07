import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import App from "./App.jsx";

try {
  const savedDark = localStorage.getItem("nexduty_dark_mode");
  if (savedDark === "1" || savedDark === "true") {
    document.documentElement.classList.add("dark");
  }
} catch {}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
