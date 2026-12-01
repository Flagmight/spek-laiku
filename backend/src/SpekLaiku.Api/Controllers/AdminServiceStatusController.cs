using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SpekLaiku.Api.Authorization;
using SpekLaiku.Api.DTOs.Responses;
using SpekLaiku.Api.Services;

namespace SpekLaiku.Api.Controllers;

// The Service status page (feature 015 contracts/service-status-api.md). Every action needs an Active Administrator;
// others get 401 or 403 before any service is checked or any error is read (spec FR-013).
[ApiController]
[Route("api/admin")]
[Authorize(Policy = AuthorizationPolicies.ActiveAdministrator)]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status500InternalServerError)]
public sealed class AdminServiceStatusController(
    ServiceCheckRunner checkRunner,
    ServiceErrorListService errorList,
    IMapper mapper) : ControllerBase
{
    // Runs a live check, or waits for the one already running (spec FR-003, FR-007).
    [HttpGet("service-status")]
    [ProducesResponseType<ServiceStatusResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<ServiceStatusResponse>> Status(CancellationToken cancellationToken)
    {
        var report = await checkRunner.RunAsync(cancellationToken);
        return mapper.Map<ServiceStatusResponse>(report);
    }

    [HttpGet("service-errors")]
    [ProducesResponseType<ServiceErrorListResponse>(StatusCodes.Status200OK)]
    public async Task<ActionResult<ServiceErrorListResponse>> RecentErrors(CancellationToken cancellationToken)
    {
        var listing = await errorList.ListRecentAsync(cancellationToken);
        return mapper.Map<ServiceErrorListResponse>(listing);
    }
}
