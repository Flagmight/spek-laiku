using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using SpekLaiku.Api;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Services;
using static SpekLaiku.Api.Services.ServiceStatusService;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// <c>GET /api/admin/service-status</c> (feature 015 contracts/service-status-api.md, spec FR-002 to FR-007). The fakes
/// answer at the check's fixed point, which no other test uses; a test that makes a service fail there puts it back.
/// Authorization is in <c>ServiceStatusAuthorizationTests</c>.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public class ServiceStatusEndpointTests(PostgreSqlApiFactory factory)
{
    private const string Path = "/api/admin/service-status";
    private const string FallbackAddress = "https://fallback.example.test/";

    [Fact]
    public async Task AllAnswer_ThreeServicesAreAvailableInOrderWithTheirTimeLimits()
    {
        ScriptAnswers();

        var body = await GetAsync(factory);

        var services = body.GetProperty("services").EnumerateArray().ToList();
        Assert.Equal(["forecast", "locationSearch", "mapDataMain"], services.Select(Name));
        Assert.All(services, service => Assert.True(service.GetProperty("available").GetBoolean()));
        Assert.All(services, service => Assert.Equal(JsonValueKind.Null, service.GetProperty("failure").ValueKind));
        Assert.All(services, service => Assert.True(service.GetProperty("responseTimeMs").GetInt32() >= 0));
        Assert.Equal([4, 5, 6], services.Select(service => service.GetProperty("timeoutSeconds").GetInt32()));
        Assert.Equal(
            ["service", "available", "responseTimeMs", "timeoutSeconds", "failure"],
            services[0].EnumerateObject().Select(property => property.Name));
        Assert.True(body.TryGetProperty("checkedAt", out _));
    }

    [Fact]
    public async Task AFailingService_IsUnavailableWithItsKindAndTheOthersAreNotAffected()
    {
        ScriptAnswers();
        factory.Forecast.ScriptFailure(CheckLatitude, CheckLongitude, FailureKind.UnexpectedStatus);
        try
        {
            var body = await GetAsync(factory);

            var services = body.GetProperty("services").EnumerateArray().ToList();
            Assert.False(services[0].GetProperty("available").GetBoolean());
            Assert.Equal(JsonValueKind.Null, services[0].GetProperty("responseTimeMs").ValueKind);
            Assert.Equal("unexpectedStatus", services[0].GetProperty("failure").GetProperty("kind").GetString());
            Assert.True(services[1].GetProperty("available").GetBoolean());
            Assert.True(services[2].GetProperty("available").GetBoolean());
        }
        finally
        {
            factory.Forecast.ScriptRecovery(CheckLatitude, CheckLongitude);
        }
    }

    [Fact]
    public async Task ACheckFindingAFailure_RecordsNoServiceError()
    {
        ScriptAnswers();
        factory.Geocoding.ScriptFailure(CheckSearchText, FailureKind.Network);
        factory.MapPlaces.ScriptFailure(CheckLatitude, CheckLongitude, FailureKind.Timeout);
        var lastId = await ServiceErrorRows.LastIdAsync(factory);
        try
        {
            var body = await GetAsync(factory);

            Assert.Equal(
                [true, false, false],
                body.GetProperty("services").EnumerateArray().Select(service => service.GetProperty("available").GetBoolean()));
            Assert.Empty(await ServiceErrorRows.AddedAfterAsync(factory, lastId));
        }
        finally
        {
            factory.Geocoding.ScriptRecoveryOfSearch(CheckSearchText);
            factory.MapPlaces.ScriptRecovery(CheckLatitude, CheckLongitude);
        }
    }

    [Fact]
    public async Task WithAFallbackServer_FourServicesAreChecked()
    {
        ScriptAnswers();
        await using var host = factory.WithWebHostBuilder(builder =>
            builder.UseSetting("MapData:FallbackServer", FallbackAddress));

        var body = await GetAsync(host);

        Assert.Equal(
            ["forecast", "locationSearch", "mapDataMain", "mapDataFallback"],
            body.GetProperty("services").EnumerateArray().Select(Name));
    }

    [Fact]
    public async Task TheAnswer_HoldsNoServerAddress()
    {
        ScriptAnswers();
        await using var host = factory.WithWebHostBuilder(builder =>
            builder.UseSetting("MapData:FallbackServer", FallbackAddress));

        var text = (await GetAsync(host)).GetRawText();

        Assert.DoesNotContain("http", text);
        Assert.DoesNotContain("example.test", text);
        Assert.DoesNotContain("overpass", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("open-meteo", text, StringComparison.OrdinalIgnoreCase);
    }

    private static string? Name(JsonElement service) => service.GetProperty("service").GetString();

    // A forecast for today and the next days at the check point, and an empty map answer there; the search text
    // answers an empty list unless a failure is scripted.
    private void ScriptAnswers()
    {
        var today = new ForecastPeriod(factory.Clock).GetCurrent().FirstDate;
        factory.Forecast.Script(
            CheckLatitude,
            CheckLongitude,
            FakeForecastClient.Fill(today, 7, 10.0, 0.0, 3.0, new TimeOnly(8, 0), new TimeOnly(16, 0)));
        factory.MapPlaces.Script(CheckLatitude, CheckLongitude, []);
    }

    private async Task<JsonElement> GetAsync(WebApplicationFactory<Program> host)
    {
        var admin = await factory.CreateUserAsync(role: "Administrator");
        using var client = host.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
        using var signIn = await client.PostAsync(
            $"{TestSignInStartupFilter.Path}?email={Uri.EscapeDataString(admin.Email!)}", content: null);
        Assert.Equal(HttpStatusCode.NoContent, signIn.StatusCode);

        using var response = await client.GetAsync(Path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }
}
