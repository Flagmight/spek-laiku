import { useEffect, useRef } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { planCheckHeadingId } from "../components/planCheckSection"
import { PlanDetailsActions } from "../components/planDetailsActions"
import { SavedPlanView } from "../components/savedPlanView"
import { unscheduledHeadingId } from "../components/scheduleView"
import { discardPlanInProgress } from "../helpers/discardPlanInProgress"
import { scheduledEntryId } from "../helpers/planProblemText"
import { usePageTitle } from "../hooks/usePageTitle"
import {
  planDuplicatedMessage,
  usePlanActionsStore,
} from "../stores/usePlanActionsStore"
import {
  planRenamedMessage,
  useRenamePlanStore,
} from "../stores/useRenamePlanStore"
import { usePlanAlternativesStore } from "../stores/usePlanAlternativesStore"
import { usePlanCheckStore } from "../stores/usePlanCheckStore"
import { useSavedPlanStore } from "../stores/useSavedPlanStore"
import type { SavedPlanStatus } from "../stores/useSavedPlanStore"
import type { NavigationState } from "../types/navigationState"
import type { SavedPlanSummary } from "../types/savedPlan"
import { AccessDeniedPage } from "./AccessDeniedPage"

// The tab title until the plan's own name is known.
const titles: Record<SavedPlanStatus, string> = {
  loading: "Saved plan",
  loaded: "Saved plan",
  notFound: "Plan not found",
  forbidden: "Access denied",
  serverError: "Saved plan",
}

// One saved plan, exactly as it was saved, in the Schedule Overview's layout (feature 010 spec User Story 4,
// FR-010), with its actions (feature 011 spec FR-019). Renaming shows "✓ Success: Plan renamed.", deleting it
// opens My plans with "Plan deleted.", and duplicating it opens the copy with "Plan duplicated.". Opening it
// also checks the saved plan against the latest forecast (feature 012 spec FR-002); it never generates a
// schedule or changes the plan.
export function PlanDetailsPage() {
  const { planId = "" } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const status = useSavedPlanStore((state) => state.status)
  const plan = useSavedPlanStore((state) => state.plan)
  const renameStatus = useRenamePlanStore((state) => state.status)
  const checkResult = usePlanCheckStore((state) => state.result)
  const checkStatus = usePlanCheckStore((state) => state.status)
  const focusTarget = usePlanAlternativesStore((state) => state.focusTarget)
  // The saved time of the newer version the plan was last loaded again for (research 12). Each newer version is
  // loaded once, so a second replacement in another tab is shown too, and versions that keep differing cannot
  // loop.
  const reloadedForNewerPlan = useRef<string | null>(null)
  // The title follows a rename, because it reads the loaded plan's name (feature 011 FR-014).
  usePageTitle(status === "loaded" && plan ? plan.name : titles[status])

  // The plan was replaced (Save changes in another tab) after this page loaded it: show the plan as it is saved
  // now, and check that version instead of showing a result for another schedule.
  useEffect(() => {
    if (
      plan &&
      checkResult &&
      checkResult.savedAt !== plan.savedAt &&
      reloadedForNewerPlan.current !== checkResult.savedAt
    ) {
      reloadedForNewerPlan.current = checkResult.savedAt
      void useSavedPlanStore.getState().load(planId)
      void usePlanCheckStore.getState().check(planId)
    }
  }, [plan, checkResult, planId])

  // After a change with an alternative, focus moves to the moved entry once the plan has been checked again, so
  // the entry carries its id; after a removal it moves to the unscheduled activities heading (feature 013 spec
  // FR-019).
  useEffect(() => {
    if (!focusTarget || !plan || checkStatus === "checking") {
      return
    }

    const target =
      focusTarget === "unscheduled"
        ? document.getElementById(unscheduledHeadingId)
        : document.getElementById(
            scheduledEntryId(
              plan.scheduled.findIndex(
                (entry) =>
                  entry.date === focusTarget.date &&
                  entry.startTime === focusTarget.startTime,
              ),
            ),
          )
    // When the check after the change failed, the entries carry no ids: focus goes to the Plan check heading, which
    // shows the error, instead of being lost (code review).
    ;(target ?? document.getElementById(planCheckHeadingId))?.focus()
    usePlanAlternativesStore.getState().clearFocusTarget()
  }, [focusTarget, plan, checkStatus])

  useEffect(() => {
    const store = useSavedPlanStore.getState()
    reloadedForNewerPlan.current = null
    void store.load(planId)
    // Checked at the same time as the plan loads, so the saved plan is shown at once (research section 13).
    void usePlanCheckStore.getState().check(planId)
    const arrival = location.state as NavigationState | null
    // A duplicate on the previous plan page brings the user to the copy with its notice (research section 12).
    if (arrival?.planNotice === "duplicated") {
      usePlanActionsStore.getState().showNotice(planDuplicatedMessage)
    }
    // Cancel editing brings the user here; the changes are discarded now that no planning step is shown.
    if (arrival?.discardPlanInProgress) {
      discardPlanInProgress()
    }
    if (arrival?.planNotice || arrival?.discardPlanInProgress) {
      navigate(location.pathname, { replace: true, state: null })
    }
    return () => {
      store.reset()
      usePlanCheckStore.getState().reset()
      usePlanAlternativesStore.getState().reset()
      usePlanActionsStore.getState().reset()
    }
  }, [planId]) // eslint-disable-line react-hooks/exhaustive-deps

  function openMyPlansAfterDelete() {
    const state: NavigationState = { planNotice: "deleted" }
    navigate("/plans", { state })
  }

  function openCopy(copy: SavedPlanSummary) {
    const state: NavigationState = { planNotice: "duplicated" }
    navigate(`/plans/${copy.id}`, { state })
  }

  if (status === "forbidden") {
    return <AccessDeniedPage />
  }

  if (status === "notFound") {
    return (
      <>
        <h1>Plan not found</h1>
        <p>This plan no longer exists.</p>
        <p>
          <Link to="/">Go to the home page</Link>
        </p>
        <p>
          <Link to="/plans">Go to My plans</Link>
        </p>
      </>
    )
  }

  if (status === "loaded" && plan) {
    return (
      <SavedPlanView
        plan={plan}
        notice={renameStatus === "renamed" ? planRenamedMessage : null}
        actions={
          <PlanDetailsActions
            plan={plan}
            onDeleted={openMyPlansAfterDelete}
            onDuplicated={openCopy}
          />
        }
      />
    )
  }

  return (
    <>
      <h1>Saved plan</h1>
      {status === "serverError" ? (
        <p role="alert">
          Error: Plan could not be loaded.{" "}
          <button
            type="button"
            onClick={() => void useSavedPlanStore.getState().retry()}
          >
            Retry
          </button>
        </p>
      ) : (
        <p role="status">Loading your plan…</p>
      )}
    </>
  )
}
