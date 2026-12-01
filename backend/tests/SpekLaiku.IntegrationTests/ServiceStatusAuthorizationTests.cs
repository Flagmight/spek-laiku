using System.Net;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// Only a signed-in Active Administrator may run the service check or read the recent errors (feature 015
/// contracts/service-status-api.md, spec FR-013, FR-014). A refused caller starts no check, so no external service is
/// called and no error is recorded. This covers constitution III: an authorization test for each protected operation.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public class ServiceStatusAuthorizationTests(PostgreSqlApiFactory factory)
{
    public static TheoryData<string> Paths => ["/api/admin/service-status", "/api/admin/service-errors"];

    public static TheoryData<string, string, string> RefusedCallers
    {
        get
        {
            var data = new TheoryData<string, string, string>();
            foreach (var path in Paths)
            {
                data.Add(path, "Registered User", nameof(AccountStatus.Active));
                data.Add(path, "Registered User", nameof(AccountStatus.Suspended));
                data.Add(path, "Administrator", nameof(AccountStatus.Suspended));
            }

            return data;
        }
    }

    [Theory]
    [MemberData(nameof(Paths))]
    public async Task Visitor_Gets401WithEmptyBodyAndNothingRuns(string path)
    {
        using var client = factory.CreateHttpsClient();
        var before = await SnapshotAsync();

        using var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsStringAsync());
        await AssertNothingRanAsync(before);
    }

    [Theory]
    [MemberData(nameof(RefusedCallers))]
    public async Task OtherSignedInUser_Gets403AndNothingRuns(string path, string role, string status)
    {
        using var client = await factory.CreateSignedInClientAsync(role, Enum.Parse<AccountStatus>(status));
        var before = await SnapshotAsync();

        using var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("services", body);
        Assert.DoesNotContain("errors", body);
        await AssertNothingRanAsync(before);
    }

    [Theory]
    [MemberData(nameof(Paths))]
    public async Task ActiveAdministrator_Gets200(string path)
    {
        using var client = await factory.CreateSignedInClientAsync("Administrator");

        using var response = await client.GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private async Task<Snapshot> SnapshotAsync() => new(
        factory.Forecast.Calls,
        factory.Geocoding.SearchCalls,
        factory.Geocoding.GetCalls,
        factory.MapPlaces.Calls,
        await ServiceErrorRows.LastIdAsync(factory));

    private async Task AssertNothingRanAsync(Snapshot before)
    {
        Assert.Equal(before.ForecastCalls, factory.Forecast.Calls);
        Assert.Equal(before.SearchCalls, factory.Geocoding.SearchCalls);
        Assert.Equal(before.GetCalls, factory.Geocoding.GetCalls);
        Assert.Equal(before.MapCalls, factory.MapPlaces.Calls);
        Assert.Empty(await ServiceErrorRows.AddedAfterAsync(factory, before.LastErrorId));
    }

    private sealed record Snapshot(int ForecastCalls, int SearchCalls, int GetCalls, int MapCalls, long LastErrorId);
}
