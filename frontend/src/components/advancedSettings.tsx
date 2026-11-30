import { useState } from "react"
import { DisclosureButton } from "./disclosureButton"
import { WeatherLimitFields } from "./weatherLimitFields"
import type { WeatherLimitValues } from "./weatherLimitFields"

interface AdvancedSettingsProps {
  // Field ids are <idPrefix>-<field>, as WeatherLimitFields makes them.
  idPrefix: string
  // The activity's shown name, for example "Cycling 2", which names the toggle for screen readers.
  name: string
  values: WeatherLimitValues
  errors: Partial<Record<keyof WeatherLimitValues, string>>
  onChange: (field: keyof WeatherLimitValues, value: string) => void
}

// An outdoor activity's weather limits behind "Advanced settings", closed at first (feature 018 FR-001 to
// FR-004). Closing it only hides the fields: the values stay in the plan and are checked and used as before.
// A limit error opens the section, so the error is shown next to its field and the first-error focus and the
// error summary links find the field (research section 4); while the error is shown it cannot be closed.
export function AdvancedSettings({
  idPrefix,
  name,
  values,
  errors,
  onChange,
}: AdvancedSettingsProps) {
  const [open, setOpen] = useState(false)
  const hasLimitError = Boolean(
    errors.maxWindMs ||
    errors.maxRainMmPerHour ||
    errors.minTemperatureC ||
    errors.maxTemperatureC,
  )
  const [hadLimitError, setHadLimitError] = useState(hasLimitError)
  // A new limit error also opens the section in its own state, adjusted during render as React recommends, so it
  // stays open after the errors clear, for example while the corrected value is checked again, unless the user
  // closes it (feature 018 code review). The error itself shows the fields in the same render as its message.
  if (hasLimitError !== hadLimitError) {
    setHadLimitError(hasLimitError)
    if (hasLimitError) {
      setOpen(true)
    }
  }
  const shown = open || hasLimitError
  const fieldsId = `${idPrefix}-advanced`

  return (
    <div className="form-field advanced-settings">
      <DisclosureButton
        className="link-button"
        text="Advanced settings"
        name={name}
        expanded={shown}
        controls={fieldsId}
        onToggle={() => setOpen(!shown)}
      />
      <div id={fieldsId}>
        {shown && (
          <WeatherLimitFields
            idPrefix={idPrefix}
            values={values}
            errors={errors}
            onChange={onChange}
          />
        )}
      </div>
    </div>
  )
}
