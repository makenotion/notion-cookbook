import { Button } from "@base-ui/react/button"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"

type SegmentedControlProps<T extends string> = {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <RadioGroup
      className="switch"
      aria-label={label}
      value={value}
      onValueChange={onChange}
    >
      {options.map((option) => (
        <Radio.Root
          key={option}
          value={option}
          nativeButton
          render={<Button />}
        >
          {option}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
