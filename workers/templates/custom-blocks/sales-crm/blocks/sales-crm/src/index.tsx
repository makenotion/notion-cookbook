import "@notionhq/custom-blocks/nds.css"
import "@notionhq/custom-blocks/scrollbars.css"
import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import { createRoot } from "react-dom/client"
import { CrmSkeleton } from "./Skeletons"
import { App } from "./App"
import "./style.css"

createRoot(document.getElementById("root")!).render(
  <NotionCustomBlock fallback={<CrmSkeleton />}>
    <App />
  </NotionCustomBlock>
)
