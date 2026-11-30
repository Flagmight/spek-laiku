interface DisclosureButtonProps {
  expanded: boolean
  // The id of the element the button shows and hides.
  controls: string
  // The visible text, for example "Advanced settings" or "Places (5)".
  text: string
  // The activity's shown name, for example "Cycling 2", which tells screen reader users which one it is.
  name: string
  className?: string
  onToggle: () => void
}

// A button that shows or hides one part of the page (feature 018 research section 2). The arrow is only a
// picture of the state; the state itself is aria-expanded. The name starts with the visible text, so voice
// control users can say what they see, as ActivityForecast does.
export function DisclosureButton({
  expanded,
  controls,
  text,
  name,
  className,
  onToggle,
}: DisclosureButtonProps) {
  return (
    <button
      type="button"
      className={className}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={`${text}, ${name}`}
      onClick={onToggle}
    >
      <span aria-hidden="true" className="disclosure-arrow">
        {expanded ? "▾" : "▸"}
      </span>
      {text}
    </button>
  )
}
