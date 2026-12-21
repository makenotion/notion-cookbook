import { Button } from "@base-ui/react/button"
import { Dialog } from "@base-ui/react/dialog"
import { openPage } from "@notionhq/custom-blocks/navigation"
import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react"
import { observeBlockViewport } from "./observeBlockViewport"
import { Skeleton } from "./Skeletons"

const Editor = lazy(() => import("./Editor"))
type EditorDialogProps = Omit<ComponentProps<typeof Editor>, "nameRef">

export function EditorDialog(props: EditorDialogProps) {
  const { initial, saving } = props
  const [notesError, setNotesError] = useState("")
  const dialog = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLElement>(null)

  // The dialog can receive focus before the lazy form mounts. Only move
  // focus if the user hasn't already navigated to a header action.
  const nameRef = useCallback((input: HTMLElement | null) => {
    name.current = input
    if (input && document.activeElement === dialog.current) {
      input.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    return observeBlockViewport(element, (top, bottom) => {
      element.style.setProperty("--top", top + "px")
      element.style.setProperty(
        "--bottom",
        Math.max(0, innerHeight - bottom) + "px"
      )
    })
  }, [])

  async function openNotes() {
    if (!initial) return
    const result = await openPage(initial.page, { mode: "side_peek" })
    if (result.status === "error") setNotesError(result.error.message)
  }

  return (
    <>
      <Dialog.Backdrop className="editor-backdrop" />
      <Dialog.Popup
        className="editor"
        ref={dialog}
        initialFocus={() => name.current ?? dialog.current}
      >
        <header>
          <Dialog.Title>{initial ? "Edit deal" : "New deal"}</Dialog.Title>
          {initial && (
            <Button disabled={saving} onClick={() => void openNotes()}>
              Open in Notion ↗
            </Button>
          )}
          <Dialog.Close
            className="editor-close"
            aria-label="Close"
            disabled={saving}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
              <path
                d="M4 4l10 10M14 4 4 14"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </Dialog.Close>
        </header>
        {notesError && <p role="alert">{notesError}</p>}
        <Suspense fallback={<EditorSkeleton />}>
          <Editor {...props} nameRef={nameRef} />
        </Suspense>
      </Dialog.Popup>
    </>
  )
}

function EditorSkeleton() {
  return (
    <>
      <span role="status" className="sr">
        Loading deal…
      </span>
      <div className="editor-fields" aria-hidden="true">
        <fieldset>
          {[36, 44, 92, 52, 36, 44, 71, 62].map((width, index) => (
            <div
              className={index === 0 || index === 7 ? "field wide" : "field"}
              key={index}
            >
              <Skeleton width={width} />
              <Skeleton height={36} />
            </div>
          ))}
        </fieldset>
      </div>
      <footer aria-hidden="true">
        <Skeleton width={60} height={14} />
        <Skeleton width={108} height={36} />
      </footer>
    </>
  )
}
