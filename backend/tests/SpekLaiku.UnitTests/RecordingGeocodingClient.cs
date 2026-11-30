using SpekLaiku.Api.Clients;

namespace SpekLaiku.UnitTests;

/// <summary>
/// Stands in for the geocoding service in service tests: answers are scripted per search text and per
/// place id, failures can be scripted, and every call is recorded so tests can see what was asked.
/// </summary>
public sealed class RecordingGeocodingClient : IGeocodingClient
{
    private readonly Dictionary<string, IReadOnlyList<GeocodingPlace>> searches = [];
    private readonly Dictionary<long, GeocodingPlace> places = [];

    public List<string> SearchTexts { get; } = [];

    public List<long> GetIds { get; } = [];

    /// <summary>When set, every call throws it, as the real client does for a service failure.</summary>
    public ExternalServiceException? Failure { get; set; }

    /// <summary>Runs at the start of each call, for example to move a test clock or to throw (feature 015).</summary>
    public Action? OnCall { get; set; }

    public void Script(string text, params GeocodingPlace[] results) => searches[text] = results;

    public void ScriptPlace(GeocodingPlace place) => places[place.Id] = place;

    public Task<IReadOnlyList<GeocodingPlace>> SearchAsync(string text, CancellationToken cancellationToken)
    {
        SearchTexts.Add(text);
        OnCall?.Invoke();
        if (Failure is not null)
        {
            throw Failure;
        }

        return Task.FromResult(searches.TryGetValue(text, out var results) ? results : []);
    }

    public Task<GeocodingPlace?> GetAsync(long id, CancellationToken cancellationToken)
    {
        GetIds.Add(id);
        OnCall?.Invoke();
        if (Failure is not null)
        {
            throw Failure;
        }

        return Task.FromResult(places.GetValueOrDefault(id));
    }
}
