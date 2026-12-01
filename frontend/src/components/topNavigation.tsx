import { NavLink } from "react-router-dom"
import { canCreatePlan } from "../helpers/canCreatePlan"
import { canViewSavedPlans } from "../helpers/canViewSavedPlans"
import { useCurrentUserStore } from "../stores/useCurrentUserStore"
import { LogoutButton } from "./logoutButton"

// A visitor sees Home, Log in and Register; a signed-in user, of any role or status, sees Home
// and Log out (FR-016, FR-021). Between them an Active Administrator also sees Service status (feature 015,
// spec FR-001), Categories (feature 003, FR-017) and Users (feature 014, spec FR-016); a Suspended Administrator
// sees none of them. A visitor and an Active Registered User also see Create plan after Home (feature 004,
// spec FR-001, FR-002). An Active Registered User also sees My plans after Create plan (feature 010, spec FR-014),
// then Account (feature 016, spec FR-010).
export function TopNavigation() {
  const status = useCurrentUserStore((state) => state.status)
  const user = useCurrentUserStore((state) => state.user)
  // Hidden while loading, so a signed-in user never sees "Log in" or "Register" flash up.
  const showVisitorLinks = status === "signedOut" || status === "error"
  const showAdministratorLinks =
    status === "signedIn" &&
    user?.role === "Administrator" &&
    user.accountStatus === "Active"

  return (
    <ul>
      <li>
        <NavLink to="/" end>
          Home
        </NavLink>
      </li>
      {canCreatePlan(status, user) && (
        <li>
          <NavLink to="/plan/setup">Create plan</NavLink>
        </li>
      )}
      {canViewSavedPlans(status, user) && (
        <>
          <li>
            <NavLink to="/plans">My plans</NavLink>
          </li>
          <li>
            <NavLink to="/account">Account</NavLink>
          </li>
        </>
      )}
      {showVisitorLinks && (
        <>
          <li>
            <NavLink to="/login">Log in</NavLink>
          </li>
          <li>
            <NavLink to="/register">Register</NavLink>
          </li>
        </>
      )}
      {showAdministratorLinks && (
        <>
          <li>
            <NavLink to="/admin/status">Service status</NavLink>
          </li>
          <li>
            <NavLink to="/admin/categories">Categories</NavLink>
          </li>
          <li>
            <NavLink to="/admin/users">Users</NavLink>
          </li>
        </>
      )}
      {status === "signedIn" && (
        <li>
          <LogoutButton />
        </li>
      )}
    </ul>
  )
}
