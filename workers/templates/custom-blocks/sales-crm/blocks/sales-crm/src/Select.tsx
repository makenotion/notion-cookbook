import type { Ref } from "react"
import { Select as BaseSelect } from "@base-ui/react/select"
import { useBlockBoundary } from "./observeBlockViewport"

type SelectProps = {
  "aria-label"?: string
  ref?: Ref<HTMLButtonElement>
  items: { value: string; label: string }[]
  value: string
  onValueChange: (value: string) => void
  disabled?: boolean
}

export function Select({
  items,
  value,
  onValueChange,
  disabled,
  ...props
}: SelectProps) {
  const boundary = useBlockBoundary()
  return (
    <BaseSelect.Root
      items={items}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next ?? "")}
    >
      <BaseSelect.Trigger className="select" {...props}>
        <BaseSelect.Value />
        <BaseSelect.Icon>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
            <path
              d="m3 5 4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          {...boundary}
          alignItemWithTrigger={false}
          sideOffset={4}
        >
          <BaseSelect.Popup className="select-popup">
            <BaseSelect.List>
              {items.map(({ value, label }) => (
                <BaseSelect.Item
                  key={value}
                  value={value}
                  className="select-item"
                >
                  <BaseSelect.ItemText>{label}</BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator>✓</BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  )
}
