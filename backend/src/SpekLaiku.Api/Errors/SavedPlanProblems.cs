using Microsoft.AspNetCore.Mvc;

namespace SpekLaiku.Api.Errors;

/// <summary>The problem bodies every saved plan endpoint answers with (features 010 to 013).</summary>
public static class SavedPlanProblems
{
    /// <summary>The 404 body for a deleted or unknown plan (feature 010 contracts).</summary>
    public static ProblemDetails NotFound() => new()
    {
        Status = StatusCodes.Status404NotFound,
        Title = "Not found.",
        Detail = "This plan no longer exists."
    };

    /// <summary>A 409 body with a <c>code</c> the page reads (feature 013 contracts/plan-alternatives-api.md).</summary>
    public static ProblemDetails Conflict(string code, string detail) => new()
    {
        Status = StatusCodes.Status409Conflict,
        Title = "Conflict.",
        Detail = detail,
        Extensions = { ["code"] = code }
    };
}
