# Quickstart: Service Status and Error Log (015)

Manual checks that prove the feature works with the real services. The automated tests are listed in [plan.md](plan.md); the answers are in [contracts/service-status-api.md](contracts/service-status-api.md).

## Prerequisites

- **Database**: the `speklaiku-pg` container is running.
- **Migration**: apply it from the repository root, with the connection string set in the same terminal:

  ```powershell
  dotnet ef database update --project .\backend\src\SpekLaiku.Api
  ```

  It applies `AddServiceErrors`.
- **API**: `dotnet run --project .\backend\src\SpekLaiku.Api --launch-profile https`.
- **Frontend**: `npm run dev`, run from `frontend/`.
- **Accounts**:
  - an Active Administrator (for example `walkthrough-admin@example.com`);
  - an Active Registered User;
  - a Suspended account.
- **Optional**: the local map data copy (`speklaiku-overpass`) with `$env:MapData__FallbackServer = "http://127.0.0.1:12345/"` before starting the API, to see the fallback row.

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

1. **After login (User Story 4)**: log in as the Administrator from the Log in page. Service status opens. Log out, open `/admin/categories`, log in when asked: Categories opens.
2. **Services (User Story 1)**:
   - "Checking services…" is shown, then four rows (three without a fallback server). Each shows "✓ Available" and a response time, and "Checked at HH:MM" is shown in Lithuanian time.
   - Select **Check again**: the button is disabled until the new result replaces the old.
   - Stop the local map data copy (`docker stop speklaiku-overpass`) and select **Check again**. "Map data (fallback server)" shows "✗ Unavailable · No connection".
   - Start the copy again.
3. **Recent errors (User Story 2)**:
   - Make the forecast fail for a user: start the API once with an unreachable forecast address, or simply disconnect the network briefly while generating a plan.
   - As a Registered User, open Places and forecast and see "Error: The weather service is unavailable."
   - As the Administrator, open Service status. Recent errors lists the failure first, with its time, "Weather forecast (Open-Meteo)" and its reason, and nothing about the user, place or dates.
   - With the main map data server failing and the fallback answering, the user sees places, and the list shows a "Main" map data error.
   - **Check again** with a failing service adds no entry.
4. **Access (User Story 3)**:
   - The Registered User has no "Service status" in the navigation, and gets Access Denied on `/admin/status`.
   - A visitor is sent to Log in with "Log in to continue.".
   - The Suspended account goes to Account Suspended.
5. **Keyboard and phone (User Story 5)**:
   - Tab to **Check again** and press Enter; focus stays on it.
   - At 390 and 320 px, each service and error is a card with labelled values, and there is no sideways scrolling.
6. **Database**: `SELECT * FROM "ServiceErrors" ORDER BY "OccurredAtUtc" DESC LIMIT 5;` shows only the time, service, server, kind and status code.
