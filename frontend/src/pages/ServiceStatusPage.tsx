import { useEffect } from "react"
import { ServiceErrorsSection } from "../components/serviceErrorsSection"
import { ServiceStatusSection } from "../components/serviceStatusSection"
import { usePageTitle } from "../hooks/usePageTitle"
import { useServiceErrorsStore } from "../stores/useServiceErrorsStore"
import { useServiceStatusStore } from "../stores/useServiceStatusStore"

// The Service status page for Active Administrators (feature 015 spec FR-001): the live check of the services, then
// the recent errors. Each section loads and fails on its own (FR-008). The stores outlive the page, so leaving it
// aborts pending requests and the next visit starts fresh, with a new check (spec Assumptions).
export function ServiceStatusPage() {
  usePageTitle("Service status")

  useEffect(() => {
    void useServiceStatusStore.getState().check()
    void useServiceErrorsStore.getState().load()
    return () => {
      useServiceStatusStore.getState().reset()
      useServiceErrorsStore.getState().reset()
    }
  }, [])

  return (
    <>
      <h1>Service status</h1>
      <ServiceStatusSection />
      <ServiceErrorsSection />
    </>
  )
}
