using AutoMapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SpekLaiku.Api.Authorization;
using SpekLaiku.Api.DTOs.Requests;
using SpekLaiku.Api.DTOs.Responses;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Errors;
using SpekLaiku.Api.RateLimiting;
using SpekLaiku.Api.Services;

namespace SpekLaiku.Api.Controllers;

// Changing one scheduled entry of a saved plan with its alternatives (feature 013 contracts/plan-alternatives-api.md):
// only the plan's owner, an Active Registered User. The requests share the plan setup request limit (spec FR-017); a
// weather failure becomes 503 in ApiExceptionHandler.
[ApiController]
[Route("api/plans/{id:guid}/schedule/{entryIndex:int:min(0)}")]
[Authorize(Policy = AuthorizationPolicies.ActiveRegisteredUser)]
[EnableRateLimiting(RateLimitPolicies.PlanSetup)]
[ProducesResponseType<SavedPlanResponse>(StatusCodes.Status200OK)]
[ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
public sealed class PlanScheduleChangesController(
    PlanScheduleChangeService changeService,
    UserManager<ApplicationUser> userManager,
    IMapper mapper) : ControllerBase
{
    // Moves the entry to an alternative's date and start, checked again on the server (spec FR-008, FR-009).
    [HttpPost("move")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult> Move(
        Guid id,
        int entryIndex,
        MovePlanEntryRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await changeService.MoveAsync(
            userManager.GetUserId(User)!, id, entryIndex, request, cancellationToken));

    // Takes the entry out of the schedule and lists it as removed; needs no forecast (spec FR-013).
    [HttpPost("remove")]
    public async Task<ActionResult> Remove(
        Guid id,
        int entryIndex,
        RemovePlanEntryRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await changeService.RemoveAsync(
            userManager.GetUserId(User)!, id, entryIndex, request, cancellationToken));

    private ActionResult ToActionResult(PlanScheduleChangeResult result) =>
        result.Outcome switch
        {
            PlanScheduleChangeOutcome.Invalid => BadRequest(result.Errors.ToValidationProblem()),
            PlanScheduleChangeOutcome.NotFound => NotFound(SavedPlanProblems.NotFound()),
            PlanScheduleChangeOutcome.Forbidden => Forbid(),
            PlanScheduleChangeOutcome.PlanChanged => Conflict(SavedPlanProblems.Conflict(
                PlanScheduleChangeResult.PlanChangedCode, PlanScheduleChangeResult.PlanChangedMessage)),
            PlanScheduleChangeOutcome.NoLongerFits => Conflict(SavedPlanProblems.Conflict(
                PlanScheduleChangeResult.NoLongerFitsCode, PlanScheduleChangeResult.NoLongerFitsMessage)),
            PlanScheduleChangeOutcome.Started => Conflict(SavedPlanProblems.Conflict(
                PlanScheduleChangeResult.StartedCode, PlanScheduleChangeResult.StartedMessage)),
            _ when result.HasPlan => Ok(mapper.Map<SavedPlanResponse>(result.Plan)),
            _ => throw new InvalidOperationException("A changed plan result needs the plan."),
        };
}
