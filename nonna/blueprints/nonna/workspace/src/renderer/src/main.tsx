import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

// Tema: claro por defecto; "oscuro" persiste en localStorage (paso 11 agrega el botón).
if (localStorage.getItem("nonna.theme") === "dark") {
  document.documentElement.classList.add("dark");
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("No se encontró #root en index.html");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
