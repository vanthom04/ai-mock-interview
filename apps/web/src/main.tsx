import { createRoot } from "react-dom/client"

import { Providers } from "@/components/providers"

import "@/globals.css"

const rootElement = document.getElementById("root")

if (rootElement === null) {
  throw new Error("The #root element was not found.")
}

createRoot(rootElement).render(<Providers />)
