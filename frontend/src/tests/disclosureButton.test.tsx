import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { DisclosureButton } from "../components/disclosureButton"

function renderButton(expanded: boolean, onToggle = vi.fn()) {
  render(
    <DisclosureButton
      expanded={expanded}
      controls="advanced-fields"
      text="Advanced settings"
      name="Cycling 2"
      onToggle={onToggle}
    />,
  )
  return onToggle
}

describe("DisclosureButton", () => {
  it("is named by its visible text and the activity, without the arrow", () => {
    renderButton(false)

    const button = screen.getByRole("button", {
      name: "Advanced settings, Cycling 2",
    })
    expect(button).toHaveTextContent("▸Advanced settings")
    expect(button.querySelector(".disclosure-arrow")).toHaveAttribute(
      "aria-hidden",
      "true",
    )
  })

  it("reports a closed part with a right-pointing arrow", () => {
    renderButton(false)

    const button = screen.getByRole("button")
    expect(button).toHaveAttribute("aria-expanded", "false")
    expect(button).toHaveAttribute("aria-controls", "advanced-fields")
    expect(button).toHaveTextContent("▸")
  })

  it("reports an open part with a down-pointing arrow", () => {
    renderButton(true)

    const button = screen.getByRole("button")
    expect(button).toHaveAttribute("aria-expanded", "true")
    expect(button).toHaveTextContent("▾")
  })

  it("does not submit a form it is in", () => {
    renderButton(false)

    expect(screen.getByRole("button")).toHaveAttribute("type", "button")
  })

  it("toggles once for each click, Enter and Space", async () => {
    const user = userEvent.setup()
    const onToggle = renderButton(false)
    const button = screen.getByRole("button")

    await user.click(button)
    expect(onToggle).toHaveBeenCalledTimes(1)

    button.focus()
    await user.keyboard("{Enter}")
    expect(onToggle).toHaveBeenCalledTimes(2)

    await user.keyboard(" ")
    expect(onToggle).toHaveBeenCalledTimes(3)
  })
})
