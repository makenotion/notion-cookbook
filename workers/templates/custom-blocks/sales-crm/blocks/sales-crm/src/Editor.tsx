import { Button } from "@base-ui/react/button"
import { Dialog } from "@base-ui/react/dialog"
import { Field } from "@base-ui/react/field"
import { Fieldset } from "@base-ui/react/fieldset"
import { Form } from "@base-ui/react/form"
import { Input } from "@base-ui/react/input"
import { useRef, useState, type ReactNode, type Ref } from "react"
import { createPage } from "@notionhq/custom-blocks/pages"
import type { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { Opportunity } from "./Crm"
import type { useDirectory } from "./directory"
import { Select } from "./Select"
import { Skeleton } from "./Skeletons"
import {
  changedProperties,
  mergeEdits,
  newDeal,
  stages,
  type Deal,
} from "./model"

type EditorProps = {
  nameRef: Ref<HTMLElement>
  source: NotionDataSource
  initial?: Opportunity
  current?: Opportunity
  stage?: string
  directory: ReturnType<typeof useDirectory>
  saving: boolean
  setSaving: (saving: boolean) => void
  onClose: (saved?: Deal & { id: string }) => void
}

export default function Editor({
  nameRef,
  source,
  initial,
  current,
  stage,
  directory,
  saving,
  setSaving,
  onClose,
}: EditorProps) {
  const form = useRef<HTMLFormElement>(null)
  const [draft, setDraft] = useState<Deal>(() => initial ?? newDeal(stage))
  const [error, setError] = useState("")
  const owner = draft.owner[0]
  const multiple = draft.owner.length > 1 || owner?.object === "group"
  const update = (patch: Partial<Deal>) => setDraft({ ...draft, ...patch })

  function submit() {
    // The iframe blocks native form submissions. Send Base UI the submit
    // event for validation without asking the browser to navigate.
    form.current?.dispatchEvent(
      new SubmitEvent("submit", { bubbles: true, cancelable: true })
    )
  }

  async function save() {
    if (saving || !draft.name.trim() || (initial && !current)) return
    const merged =
      initial && current ? mergeEdits(initial, draft, current) : draft
    if (!merged) {
      setError(
        "Someone changed the same fields. Cancel and reopen the deal to review their changes."
      )
      return
    }
    const properties = changedProperties(merged, current)
    if (!Object.keys(properties).length) {
      onClose()
      return
    }
    setSaving(true)
    setError("")
    try {
      if (initial) {
        const result = await initial.page.updateByKey({ properties })
        if (result.status === "error") setError(result.error.message)
        else onClose({ ...merged, id: initial.id })
      } else {
        const result = await createPage({ parent: source, properties })
        if (result.status === "error") setError(result.error.message)
        else onClose({ ...merged, id: result.page.target.pageId })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Form
        className="editor-fields"
        ref={form}
        onFormSubmit={() => void save()}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            e.target instanceof HTMLInputElement &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault()
            submit()
          }
        }}
      >
        <Fieldset.Root disabled={saving}>
          <DealField name="name" label="Deal" wide>
            <Input
              ref={nameRef}
              placeholder="Company or opportunity"
              value={draft.name}
              maxLength={2000}
              required
              pattern=".*\S.*"
              onValueChange={(name) => update({ name })}
            />
          </DealField>
          <DealField name="stage" label="Stage">
            <Select
              value={draft.stage}
              onValueChange={(stage) => update({ stage })}
              items={[
                ...(!stages.includes(draft.stage)
                  ? [{ value: draft.stage, label: draft.stage || "No stage" }]
                  : []),
                ...stages.map((value) => ({ value, label: value })),
              ]}
            />
          </DealField>
          <DealField name="amount" label="Amount (USD)">
            <Input
              type="number"
              placeholder="0"
              min="0"
              step="0.01"
              value={draft.amount ?? ""}
              onValueChange={(amount) =>
                update({ amount: amount === "" ? null : Number(amount) })
              }
            />
          </DealField>
          <DealField name="contact" label="Contact">
            <Input
              value={draft.contact}
              maxLength={2000}
              onValueChange={(contact) => update({ contact })}
            />
          </DealField>
          <DealField name="email" label="Email">
            <Input
              type="email"
              value={draft.email}
              onValueChange={(email) => update({ email })}
            />
          </DealField>
          <DealField name="owner" label="Owner">
            {directory.initialLoading ? (
              <Skeleton height={36} />
            ) : (
              <Select
                disabled={multiple}
                value={owner?.id ?? ""}
                onValueChange={(id) =>
                  update({ owner: id ? [{ object: "user", id }] : [] })
                }
                items={
                  multiple
                    ? [{ value: owner.id, label: "Manage owners in Notion" }]
                    : [
                        { value: "", label: "Unassigned" },
                        ...(owner && !directory.people.has(owner.id)
                          ? [{ value: owner.id, label: "Current owner" }]
                          : []),
                        ...[...directory.people].map(([value, label]) => ({
                          value,
                          label,
                        })),
                      ]
                }
              />
            )}
          </DealField>
          <DealField name="followUp" label="Follow-up">
            <Input
              type="date"
              value={draft.followUp}
              onValueChange={(followUp) => update({ followUp })}
            />
          </DealField>
          {directory.loading && !directory.initialLoading && (
            <Skeleton width={136} height={36} />
          )}
          {directory.more && (
            <Button onClick={directory.more}>Load more owners</Button>
          )}
          {directory.error && (
            <p role="alert" className="wide">
              {directory.error}
            </p>
          )}
          <DealField name="nextStep" label="Next step" wide>
            <Input
              placeholder="What needs to happen next?"
              maxLength={2000}
              value={draft.nextStep}
              onValueChange={(nextStep) => update({ nextStep })}
            />
          </DealField>
        </Fieldset.Root>
      </Form>
      {error && <p role="alert">{error}</p>}
      {initial && !current && (
        <p role="alert">
          This deal is no longer available. Close the editor to refresh the
          pipeline.
        </p>
      )}
      <footer>
        <Dialog.Close disabled={saving}>Cancel</Dialog.Close>
        <Button
          className="primary"
          onClick={submit}
          disabled={saving || !draft.name.trim() || (!!initial && !current)}
        >
          {saving ? "Saving…" : initial ? "Save changes" : "Create deal"}
        </Button>
      </footer>
    </>
  )
}

type DealFieldProps = {
  name: keyof Deal
  label: string
  wide?: boolean
  children: ReactNode
}

function DealField({ name, label, wide, children }: DealFieldProps) {
  return (
    <Field.Root name={name} className={wide ? "field wide" : "field"}>
      <Field.Label>{label}</Field.Label>
      {children}
      <Field.Error className="field-error" />
    </Field.Root>
  )
}
