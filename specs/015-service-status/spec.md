# Feature Specification: Service Status and Error Log

**Feature Branch**: `015-service-status`
**Created**: 2026-11-30
**Status**: Draft
**Input**: An Active Administrator opens a new "Service status" page (project FR-030, FR-043), which becomes the Administrator's default page after login (the Administrator half of FR-040). The page checks every external service the application uses (the Open-Meteo forecast, Open-Meteo location search, the main map data server, and the fallback map data server when one is configured) and shows each as "✓ Available" or "✗ Unavailable" with the response time and the kind of failure. It also lists the recent errors of those services from users' real requests, kept in the application's database for 30 days or the last 500, whichever is less, without any user data. Out of scope: alerts or emails, charts or history, changing service settings, clearing the log by hand, and logging errors that are not service errors.

## Clarifications

### Session 2026-11-30

- Q: How does the page decide whether a service is available? → A: A live check. Opening the page, and **Check again**, send one small request to each service and show the result (FR-003 to FR-007).
- Q: Which services are listed? → A: Every external service the application calls: the weather forecast, location search, the main map data server, and the fallback map data server only when one is configured (FR-002).
- Q: Where are the recent errors kept? → A: In the application's database, so they survive a restart. They are kept for 30 days or the newest 500, whichever is less (FR-009 to FR-012).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See whether the external services work right now (Priority: P1)

As an Administrator, I want to see at a glance whether the weather forecast, location search and map data services answer right now, so that I know whether users can plan, and which service is at fault when they cannot.

**Why this priority**: This is project FR-030. Today the only way to know is to try a plan, or to read the API's log on the server.

**Independent Test**: Sign in as an Active Administrator. The Service status page opens, shows "Checking services…", then one row per service with "✓ Available" or "✗ Unavailable", its response time and the time of the check. With one service made to fail, that row shows "✗ Unavailable" and the kind of failure, and the other rows are unaffected.

**Acceptance Scenarios**:

1. **Given** a signed-in Active Administrator, **When** they open the Service status page, **Then** they see the main heading "Service status", a "Services" section that shows and announces "Checking services…", and then one row per service: "Weather forecast (Open-Meteo)", "Location search (Open-Meteo)", "Map data (main server)", and "Map data (fallback server)" only when a fallback server is configured.
2. **Given** the check has finished, **When** a service answered correctly, **Then** its row shows "✓ Available" and its response time in seconds with one decimal (for example "0.4 s").
3. **Given** the check has finished, **When** a service did not answer correctly, **Then** its row shows "✗ Unavailable" and the reason in words: "No answer within N seconds", "No connection", "Unexpected answer: status 502" (with the real status code) or "The answer could not be read".
4. **Given** the check has finished, **Then** the section says "Checked at HH:MM" in Lithuanian time, and the result is announced without moving focus.
5. **Given** the results are shown, **When** the Administrator selects **Check again**, **Then** "Checking services…" is shown and announced, **Check again** is disabled until the check ends, and the rows and the check time are replaced by the new results.
6. **Given** a check, **Then** no row shows a server address, and no request sent by the check contains any user's location, dates, plan or account data.
7. **Given** the whole check cannot be answered by the application (a technical failure, the network fails, or no answer within 15 seconds), **Then** "Error: Service status could not be read." is shown with a **Retry** button that runs the check again.

---

### User Story 2 - See the recent service errors (Priority: P1)

As an Administrator, I want to see the recent failures of the external services during users' real requests, so that I can tell a short outage from a lasting problem and know when it started.

**Why this priority**: This is project FR-043. A live check shows only this moment; the errors show what users met.

**Independent Test**: Make the forecast service fail during a user's request on Places and forecast. Then, as an Active Administrator, open Service status: "Recent errors" lists that failure first with its time, "Weather forecast (Open-Meteo)" and its reason, and nothing about the user or their plan.

**Acceptance Scenarios**:

1. **Given** a signed-in Active Administrator on Service status, **Then** below the services they see a "Recent errors" section, which shows and announces "Loading recent errors…" and then the errors, newest first.
2. **Given** recent errors exist, **Then** each shows its time in Lithuanian time ("Mon 30 Nov 2026 at 14:05"), the service, the map data server ("Main" or "Fallback") for map data errors, and the reason in the same words as User Story 1 scenario 3, except "No answer in time" for a timeout.
3. **Given** more than 50 errors are kept, **Then** the 50 newest are shown, with "Showing the 50 most recent of N errors from the last 30 days."
4. **Given** no error is kept, **Then** the section says "No service errors in the last 30 days."
5. **Given** the errors cannot be loaded, **Then** "Error: Recent errors could not be read." is shown with a **Retry** button, and the Services section is not affected.
6. **Given** a user's request on any page fails because an external service failed, **When** the Administrator opens Service status, **Then** that failure is in the list. When the main map data server failed and the fallback answered, the main server's failure is listed although the user saw no error.
7. **Given** Check again or the first check on the page found a service unavailable, **Then** that result is **not** added to Recent errors.
8. **Given** any stored error, **Then** it contains no user's location, dates, plan, map place tags, request text, email or account, and nothing in the page lets the Administrator see them.

---

### User Story 3 - Only an Active Administrator sees the service status (Priority: P1)

As the project owner, I want the service status and the error list to be visible only to Active Administrators, so that users cannot see the internals of the application.

**Why this priority**: Constitution III and IV: an authorization test for each protected operation, enforced on the server.

**Independent Test**: Request the page and its server operations as a visitor, an Active Registered User, a Suspended user and a Suspended Administrator, and check that only the Active Administrator gets the status and the errors.

**Acceptance Scenarios**:

1. **Given** a signed-in Active Administrator, **When** they look at the navigation, **Then** they see "Service status" after "Home" and before "Categories", and selecting it opens the page.
2. **Given** a visitor, a Registered User or a Suspended user, **When** they look at the navigation, **Then** they do not see "Service status".
3. **Given** a visitor, **When** they open the Service status address, **Then** they are sent to Log in with "Log in to continue.", and after logging in as an Active Administrator the page opens.
4. **Given** a signed-in Active Registered User, **When** they open the address, **Then** the Access Denied page is shown.
5. **Given** a signed-in Suspended user (Registered User or Administrator), **When** they open the address, **Then** they are sent to the Account Suspended page.
6. **Given** anyone who is not a signed-in Active Administrator, **When** they ask the server for the service check or the recent errors directly, **Then** the request is refused, no check is run and no error is shown.

---

### User Story 4 - Land on Service status after logging in (Priority: P2)

As an Administrator, I want Service status to open when I log in, so that I see at once whether the application can serve users.

**Why this priority**: The Administrator half of project FR-040. It saves a click but the page works without it.

**Independent Test**: Log in as an Active Administrator from the Log in page without a return address: Service status opens. Log in after being sent from the Categories page: Categories opens.

**Acceptance Scenarios**:

1. **Given** an Active Administrator logs in without a requested page, **Then** Service status opens.
2. **Given** an Active Administrator was sent to Log in from another page they may open, **When** they log in, **Then** that page opens instead.
3. **Given** a Registered User or a Suspended user logs in, **Then** they land where they do today (Home, the requested page, or Account Suspended).

---

### User Story 5 - Use the page with keyboard, screen reader and on a phone (Priority: P2)

As an Administrator who uses a keyboard, a screen reader or a phone, I want to read the status and the errors in the same way as everyone else.

**Why this priority**: Project NFR-004 and NFR-011 to NFR-015; the page works without them for most users.

**Independent Test**: Use the page with the keyboard only, and at 320 px wide.

**Acceptance Scenarios**:

1. **Given** the page, **Then** it has exactly one main heading "Service status", the browser tab title "Service status - Spėk laiku", and "Skip to main content" as the first focusable item.
2. **Given** the page, **When** a keyboard user moves through it, **Then** **Check again** and any **Retry** can be reached and used, and focus stays on **Check again** after a check.
3. **Given** a desktop screen, **Then** the services and the errors are tables with header rows; **Given** a phone-sized screen, **Then** each service and each error is a card with each value labelled ("Status: ✓ Available"), there is no horizontal scrolling down to 320 px, and buttons are full width and at least 44 × 44 px.
4. **Given** any status, **Then** it is told by the words "Available" or "Unavailable" and ✓ or ✗, never by colour alone.

### Edge Cases

- One service is very slow: its row shows "No answer within N seconds" after its own time limit; the other rows still show their results, and the whole check ends within 15 seconds.
- **Check again** pressed several times quickly: one check runs; the button is disabled while it runs.
- Two Administrators open the page at the same time: each gets a result; the server does not run more than one check at a time, so a request that arrives during a check gets that check's result.
- No fallback map data server is configured: its row is not shown at all, rather than shown as unavailable.
- The fallback server is configured but the main server works: both rows are checked and shown.
- A user's request fails part-way because the user left the page (the request was cancelled): nothing is recorded, because the service did not fail.
- The application's own request limit refuses a user ("Too many requests"): nothing is recorded, because no service failed.
- Recording an error fails (for example the database is briefly unavailable): the user's request ends exactly as it would without recording, and the recording failure is written to the API log.
- Many failures at once (a service is down while many users plan): each failure is recorded; older ones beyond 500 are removed, so the list never grows past 500.
- An error is exactly 30 days old: it is removed at the next clean-up; the list never shows errors older than 30 days.
- The Administrator's session expires while the page is open: **Check again** or **Retry** sends them to Log in with "Your session has expired. Log in again.", and they return to Service status afterwards.
- The Administrator is suspended by another Administrator while the page is open: the next check is refused and they are sent to the Account Suspended page.
- The time of an error falls on a summer-time change: it is shown in Lithuanian time as for saved plans (feature 010).

## Requirements _(mandatory)_

IDs in this specification are local to this feature. The related project requirements are listed in the traceability table at the end.

### Functional Requirements

- **FR-001**: The system MUST provide a Service status page with the main heading "Service status", a "Services" section and a "Recent errors" section, for Active Administrators only.
- **FR-002**: The Services section MUST list, in this order, "Weather forecast (Open-Meteo)", "Location search (Open-Meteo)", "Map data (main server)" and, only when a fallback map data server is configured, "Map data (fallback server)". It MUST NOT show any server address.
- **FR-003**: Opening the page and selecting **Check again** MUST check every listed service at that moment by sending it one small request that contains no user's location, dates, plan, tags or account data. The services MUST be checked at the same time, not one after another.
- **FR-004**: A service MUST be shown as "✓ Available" when it answered with a correct answer within its time limit, with the response time in seconds to one decimal; otherwise as "✗ Unavailable" with one of the reasons "No answer within N seconds" (N is that service's time limit), "No connection", "Unexpected answer: status <code>" or "The answer could not be read". The time limits MUST be the same ones the application uses for that service in users' requests.
- **FR-005**: While a check runs, the Services section MUST show and announce "Checking services…" without moving focus, and **Check again** MUST be disabled. After it, the section MUST show "Checked at HH:MM" in Lithuanian time and announce that the services were checked.
- **FR-006**: The whole check MUST end within 15 seconds. If the application cannot give the check's result (a technical failure, a network failure, or no answer within 15 seconds), the section MUST show "Error: Service status could not be read." with **Retry**, which runs the check again.
- **FR-007**: The server MUST NOT run more than one check at a time. A check request that arrives while one runs MUST get that check's result. Check results MUST NOT be stored as errors.
- **FR-008**: The Recent errors section MUST show and announce "Loading recent errors…" while loading, then the newest 50 kept errors, newest first. Each MUST show its time ("Mon 30 Nov 2026 at 14:05" in Lithuanian time), the service name as in FR-002 (without "(main server)"/"(fallback server)" for map data), the map data server ("Main" or "Fallback") for map data errors, and the reason in the words of FR-004, except that a timeout reads "No answer in time" because a past request's time limit is not kept (changed during planning, contract). With more than 50 kept, it MUST say "Showing the 50 most recent of N errors from the last 30 days."; with none, "No service errors in the last 30 days."; on failure, "Error: Recent errors could not be read." with **Retry**. The two sections MUST load and fail independently.
- **FR-009**: The system MUST record each failure of the weather forecast, location search or a map data server that happens while serving a user's request: its time, the service, the map data server for map data, the kind of failure and the status code when there is one. A map data server that fails before the fallback answers MUST be recorded too.
- **FR-010**: A recorded error MUST NOT contain any location, coordinates, dates, plan data, map place tags, query or request text, search text, user id, email or other account data.
- **FR-011**: Cancelled requests and the application's own "Too many requests" refusals MUST NOT be recorded. A failure to record an error MUST NOT change the user's request or its answer, and MUST be written to the API log without user data.
- **FR-012**: The system MUST keep recorded errors for at most 30 days and at most the newest 500, removing older ones automatically. Administrators MUST NOT be able to add, change or delete recorded errors.
- **FR-013**: Only a signed-in Active Administrator may open the page, run the check or read the recorded errors. The server MUST refuse anyone else, whatever the browser shows, and run no check for them. A visitor who opens the page MUST be sent to Log in with "Log in to continue." and returned to it after logging in; an Active Registered User MUST see the Access Denied page; a Suspended user MUST be sent to the Account Suspended page.
- **FR-014**: The navigation MUST show "Service status" to Active Administrators only, after "Home" and before "Categories".
- **FR-015**: After logging in, an Active Administrator without a requested page MUST be sent to Service status. A requested page MUST still win, and the destinations of Registered Users and Suspended users MUST NOT change.
- **FR-016**: The page MUST have exactly one main heading, the browser tab title "Service status - Spėk laiku", the "Skip to main content" link first, and be usable by keyboard and screen reader. Statuses MUST be told by ✓ or ✗ and words, never by colour alone.
- **FR-017**: On desktop screens the services and errors MUST be tables with header rows; on screens down to 320 px each row MUST be a card with labelled values, buttons full width and at least 44 × 44 px, and no horizontal scrolling.
- **FR-018**: `docs/ux-design.md` MUST be updated: the Service status states (section 6), the navigation and after-login rows (section 7), and the screen's layout row (section 8).

### Key Entities

- **Service check result** (not stored): for one service at one moment, the service, whether it is available, the response time or the reason, and the time of the check.
- **Recorded service error**: one failure of an external service during a user's request: when, which service, which map data server, the kind of failure and the status code. It belongs to no user and holds no user data. Kept 30 days, at most 500.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An Administrator sees the current status of every external service within 15 seconds of opening Service status, which opens directly after login when no other page was requested.
- **SC-002**: 100% of service failures during users' requests appear in Recent errors, newest first, the next time the page is opened.
- **SC-003**: 0 recorded errors contain a user's location, dates, plan, tags, search text or account.
- **SC-004**: 100% of requests for the check or the errors by anyone other than a signed-in Active Administrator are refused, whether made through the page or directly to the server.
- **SC-005**: Recent errors never hold more than 500 errors or any error older than 30 days.
- **SC-006**: A user's request that fails because a service failed gives the same answer as before this feature, even when recording the error fails. Recording adds only one small database write and its clean-up to that request.
- **SC-007**: The page can be used with the keyboard only, every status is announced as words, and it fits a 320 px screen without horizontal scrolling.

## Assumptions

- "Small request" means the cheapest request each service accepts that proves it can answer real questions: for example a one-hour forecast for a fixed point, a one-letter location search, and a tiny map data query around a fixed point. The fixed point is a constant chosen by the application (not any user's location); the technical plan chooses the exact requests.
- The live check uses the same time limits and servers as users' requests, so "Available" means users' requests to that service would work at that moment.
- Opening the page runs a check every time; there is no stored "last check". Checks are cheap enough for the few Administrators the project has, and FR-007 stops two checks overlapping.
- 50 errors are shown because more would not fit a page usefully; all kept errors still count towards N.
- Lithuanian time is used for display, as on saved plans (feature 010).
- A failure that ends in "Too many requests" from the external service itself (its status 429) is a service failure and is recorded with that status code; only the application's own request limit is excluded.
- Retention is applied when errors are recorded and when the list is read, so no separate scheduled job is needed; the technical plan may choose otherwise as long as FR-012 holds.
- The API's log warnings for service failures (features 006, 007, 017) stay as they are; the database record is in addition to them.
- The Administrator's navigation keeps "Home" as it is today.
- The interface uses one language.

## Dependencies

- Feature 002 User Login and Logout (merged): sign-in, the after-login destination, the "Log in to continue." and "Your session has expired. Log in again." redirects.
- Feature 003 Activity Category Management (merged): the Access Denied page and the admin navigation.
- Feature 004 Plan Location and Dates (merged): location search, a checked service.
- Feature 006 Hourly Forecast (merged): the forecast service and its failure kinds.
- Feature 007 Nearby Places (merged) and feature 017 Map Data Service Reliability (merged): the map data servers, the fallback, and their failure kinds and time limits.
- Feature 010 Save and View Plans (merged): Lithuanian time display.
- Feature 014 Administrator Account Access Management (merged): account status and the Account Suspended page; the admin table and card layout.
- Related UX material: the Admin: Service Status screen in section 1, Journey 4, the Service Status states in section 6, sections 7 and 8, and the accessibility rules in `docs/ux-design.md`.

## Scope Boundaries

**In scope**: the Service status page and its navigation item; the live check of every external service with **Check again**; recording service failures from users' requests without user data, with 30-day and 500-error retention; the Recent errors list; the server rules that only Active Administrators see them; the Administrator's after-login destination; and the matching documentation.

**Out of scope**: alerts, emails or notifications; charts, uptime history or statistics; changing service addresses or time limits from the page; clearing or editing the error list by hand; recording errors that are not external service failures (for example validation errors or the application's own crashes); and showing which user met an error.

## Traceability to project requirements

| Source | Covered by |
| --- | --- |
| FR-030 (Administrator views the status of the weather and map services) | FR-001 to FR-007, User Story 1 |
| FR-043 (Administrator views recent weather and map service errors) | FR-008 to FR-012, User Story 2 |
| FR-040 (Administrator goes to Service status after login) | FR-015, User Story 4 |
| Privacy: service errors hold no user data, and no server address is shown | FR-002, FR-010 |
| NFR-004 (keyboard use) | FR-016, User Story 5 |
| NFR-011 (desktop and mobile layout) | FR-017 |
| NFR-013 (announce loading and status) | FR-005, FR-008 |
| NFR-014 (heading, page title, skip link) | FR-016 |
| Constitution III (authorization test for each protected operation) | FR-013, User Story 3 |
| Constitution IV (server-side authorization, no sensitive data in logs) | FR-010, FR-011, FR-013 |
| Constitution VI (documentation) | FR-018 |
| UX design section 6 (Service Status states) | FR-005, FR-006 |
| UX design section 7 (navigation and after-login) | FR-014, FR-015 |
