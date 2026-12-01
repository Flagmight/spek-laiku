# Quickstart: Alternative Suggestions (013)

Manual checks that prove the feature works end to end. The automated tests are listed in [plan.md](plan.md); the requests and answers are in [contracts/plan-alternatives-api.md](contracts/plan-alternatives-api.md).

## Prerequisites

- **Database**: the `speklaiku-pg` container is running.
- **Migration**: apply it with the connection string set in the same terminal:

  ```powershell
  dotnet ef database update --project .\backend\src\SpekLaiku.Api
  ```

  It applies `AddSavedPlanVersion`, which should create no column (`xmin` is a system column).
- **API**: `dotnet run --project .\backend\src\SpekLaiku.Api --launch-profile https`.
- **Frontend**: `npm run dev`, run from `frontend/`.
- **Accounts**:
  - an Active Registered User (for example `walkthrough-b@example.com`);
  - a second Registered User;
  - an Administrator.
- **Map data**: for creating the test plan only, set `$env:MapData__MainServer = "http://127.0.0.1:12345/"` with the local copy running. The alternatives themselves never need map data.
- **A plan with a problem**: save a plan with an outdoor activity whose weather limits are tight. For example, Kayaking with "Max wind" set to 0 under Advanced settings, as the 012 walkthrough did, makes every hour fail. Also save a plan where only some hours fail: set the wind limit just above the calmest hours shown on step 3.

## Automated checks

```text
dotnet build SpekLaiku.slnx
dotnet test SpekLaiku.slnx
dotnet format SpekLaiku.slnx --verify-no-changes

cd frontend
npm run lint
npm run format:check
npm test
npm run build
```

## Manual checks

1. **Alternatives shown (User Story 1)**:
   - Open the plan whose activity fails only some hours.
   - Its schedule entry shows "✗ Problem", its reasons, and below them "Alternatives" with up to 3 times.
   - Each time shows its weather, and none of them breaks a limit (compare with step 3's hours).
   - Times on the same date come first, nearest to the original time.
2. **Accept (User Story 2)**:
   - Select **Accept** on the first alternative. "Applying changes…" is announced, then "✓ Success: Changes applied.".
   - The entry moves to the new time with new weather, focus moves to it, and the new check shows no problem for it.
   - My plans lists the plan first, with the new saved time.
3. **No longer fits / plan changed**:
   - Open the plan in two tabs. Accept an alternative in the first tab, then accept one in the second.
   - The second tab shows "This plan was changed since it was checked. It is checked again now." and the current plan.
4. **Reject, keep, remove (User Story 3)**:
   - Reject an alternative: it disappears and the saved plan is unchanged; select **Recalculate** and it is back.
   - Open the plan whose activity fails every hour: "No alternative found for this activity. Keep it or remove it.".
   - **Keep** changes nothing.
   - **Remove from schedule** lists the activity under the unscheduled activities as "Removed from the schedule", and the next entry's trip is updated.
5. **Weather service down**:
   - Start the API with `$env:HTTPS_PROXY = "http://127.0.0.1:9"` and `$env:NO_PROXY = "geocoding-api.open-meteo.com"`.
   - The check shows "Error: The forecast could not be updated. Your saved plan is unchanged.".
   - No alternatives are shown, and the saved plan is unchanged.
   - Send a move with curl: it answers 503 with `"service": "forecast"`, and the plan is unchanged.
   - Send a remove with curl: it still works, because it needs no forecast.
   - The Service status page lists the forecast failures (feature 015).
6. **Access (User Story 4)**, with curl or the browser's network tools:
   - Send a move and a remove for the plan as a visitor (401), as the second Registered User (403) and as the Administrator (403).
   - Send a move with a slot that breaks a limit (409 `noLongerFits`).
   - Send a move with an old version (409 `planChanged`).
   - After each refusal, `GET /api/plans/{id}` shows the plan unchanged.
7. **Keyboard and phone (User Story 5)**:
   - Tab to **Accept** and press Enter; focus lands on the moved entry.
   - At 390 and 320 px, each alternative is a card with labelled values and full-width buttons, with no sideways scrolling.
