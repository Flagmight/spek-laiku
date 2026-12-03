# Quickstart: UI Polish (018)

Manual checks that prove the feature works in a real browser. The automated tests are listed in [plan.md](plan.md); the controls and texts are in [contracts/ui-contract.md](contracts/ui-contract.md).

## Prerequisites

- The local PostgreSQL database is running, with the connection string set and the migrations applied (see "Run the application" in `README.md`).
- Backend: `dotnet run --project backend/src/SpekLaiku.Api --launch-profile https`, run from the repository root.
- Frontend: `npm run dev`, run from `frontend/`.
- A Registered User account with at least four saved plans whose names and locations look like the review: "EditMuseum" in Klaipėda, "TestPlanWork" in Kaunas, and "Test1" and "Test2" in Panevėžys. Add one plan with an 80-character name.

## Automated checks

```text
cd frontend
npm run lint
npm test
npm run build

cd ..
dotnet build SpekLaiku.slnx
dotnet test SpekLaiku.slnx
```

All must pass. The backend is unchanged; it is run to prove that.

## Manual checks

Check each at 1280, 1024, 768, 390 and 320 px wide, using the browser's device toolbar. At every width the page must not scroll sideways.

1. **Advanced settings (User Story 1)**:
   - Create a plan and add Cycling. Only Duration, Requires daylight, "▸ Advanced settings" and Remove show.
   - Open Advanced settings: the four limits show with 10, 1, 5 and 32. Close it.
   - Continue: step 3 shows "Wind up to 10 m/s · Rain up to 1 mm/h · 5 to 32 °C".
   - Go Back, open Advanced settings, set Max wind to 99, close it, and Continue. The section opens by itself, "Error: …" shows next to Max wind, and focus is on that field.
   - Add Museum: it has no Advanced settings.
2. **Places toggle (User Story 2)**:
   - On step 3, Cycling shows "▸ Places (5)", the hint sentence, its summary line, its forecast result and "Show forecast details", with no places listed.
   - Open "Places (5)": the arrow turns down and the five places show as before.
   - With a screen reader, the toggle is read as "Places (5), Cycling, button, collapsed".
3. **Button gap (spec FR-009)**: "Generate schedule" and "Back" have a clear gap on desktop, and are stacked full width at 390 px.
4. **Back to My plans (User Story 3)**:
   - Generate the schedule. The bottom link reads "Back" and returns to step 3.
   - Generate again and save the plan. The link reads "Back to My plans" and opens My plans with the new plan.
5. **My plans (User Story 4)**:
   - At 1280 and 1024 px: the page is wider, the header lines up with it, no name, location, date or saved time breaks inside a word, and each row shows Open, Duplicate and Delete as three matching buttons on one line. The 80-character name wraps between words.
   - At 768, 390 and 320 px: plans are cards, with the buttons below each card.
   - Zoom to 200% at 1280 px: cards, no sideways scrolling.
   - Home, signed in: the saved plans block shows Open as a button, and otherwise looks as before.
6. **User accounts (not changed)**: As an Administrator, the User accounts page looks as before.
