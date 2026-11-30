import { useEffect } from "react"
import { ServiceErrorsSection } from "../components/serviceErrorsSection"
import { usePageTitle } from "../hooks/usePageTitle"
import { useServiceErrorsStore } from "../stores/useServiceErrorsStore"

// The Service status page for Active Administrators (feature 015 spec FR-001). Each section loads and fails on its
// own (FR-008). The stores outlive the page, so leaving it aborts pending requests and the next visit starts fresh.
export function ServiceStatusPage() {
  usePageTitle("Service status")

  useEffect(() => {
    void useServiceErrorsStore.getState().load()
    return () => useServiceErrorsStore.getState().reset()
  }, [])

  return (
    <>
      <h1>Service status</h1>
      <ServiceErrorsSection />
    </>
  )
}
