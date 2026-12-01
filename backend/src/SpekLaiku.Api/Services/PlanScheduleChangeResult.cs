using System.Diagnostics.CodeAnalysis;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Services;

/// <summary>What moving or removing a scheduled entry produced (feature 013 contracts/plan-alternatives-api.md).</summary>
public enum PlanScheduleChangeOutcome
{
    /// <summary>Saved; carries the plan: 200.</summary>
    Changed,

    /// <summary>A missing or malformed field, or an entry index outside the schedule: 400.</summary>
    Invalid,

    /// <summary>No plan has this id: 404.</summary>
    NotFound,

    /// <summary>The plan belongs to another user: 403, never with plan data.</summary>
    Forbidden,

    /// <summary>The plan changed after the check, or while this change was saved: 409 "planChanged".</summary>
    PlanChanged,

    /// <summary>The entry has started, or the slot no longer fits the latest forecast: 409 "noLongerFits".</summary>
    NoLongerFits,

    /// <summary>The entry to remove has started: 409 "started".</summary>
    Started,
}

/// <summary>The result of a move or a remove, in the shape of <see cref="SavedPlanChange"/>.</summary>
public sealed record PlanScheduleChangeResult
{
    public const string PlanChangedCode = "planChanged";
    public const string PlanChangedMessage = "This plan was changed since it was checked. It is checked again now.";
    public const string NoLongerFitsCode = "noLongerFits";
    public const string NoLongerFitsMessage = "This alternative no longer fits the forecast. Choose another.";
    public const string StartedCode = "started";
    public const string StartedMessage = "This activity has already started. It cannot be removed.";

    private PlanScheduleChangeResult()
    {
    }

    public PlanScheduleChangeOutcome Outcome { get; private init; }

    public SavedPlan? Plan { get; private init; }

    public IReadOnlyList<KeyValuePair<string, string>> Errors { get; private init; } = [];

    [MemberNotNullWhen(true, nameof(Plan))]
    public bool HasPlan => Plan is not null;

    public static PlanScheduleChangeResult Changed(SavedPlan plan) =>
        new() { Outcome = PlanScheduleChangeOutcome.Changed, Plan = plan };

    public static PlanScheduleChangeResult Invalid(IReadOnlyList<KeyValuePair<string, string>> errors) =>
        new() { Outcome = PlanScheduleChangeOutcome.Invalid, Errors = errors };

    public static readonly PlanScheduleChangeResult NotFound = new() { Outcome = PlanScheduleChangeOutcome.NotFound };
    public static readonly PlanScheduleChangeResult Forbidden = new() { Outcome = PlanScheduleChangeOutcome.Forbidden };
    public static readonly PlanScheduleChangeResult PlanChanged = new() { Outcome = PlanScheduleChangeOutcome.PlanChanged };
    public static readonly PlanScheduleChangeResult NoLongerFits = new() { Outcome = PlanScheduleChangeOutcome.NoLongerFits };
    public static readonly PlanScheduleChangeResult Started = new() { Outcome = PlanScheduleChangeOutcome.Started };
}
