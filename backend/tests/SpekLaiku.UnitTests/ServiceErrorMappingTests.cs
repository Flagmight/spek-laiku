using AutoMapper;
using Microsoft.Extensions.DependencyInjection;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.DTOs.Responses;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Mapping;
using SpekLaiku.Api.Services;

namespace SpekLaiku.UnitTests;

/// <summary>
/// A recorded service error maps to exactly the five values of feature 015 contracts/service-status-api.md, with the
/// contract's camelCase names.
/// </summary>
public sealed class ServiceErrorMappingTests : IDisposable
{
    private static readonly DateTime Occurred = new(2026, 11, 30, 12, 5, 0, DateTimeKind.Utc);

    private readonly ServiceProvider provider;
    private readonly IMapper mapper;

    public ServiceErrorMappingTests()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddAutoMapper(_ => { }, typeof(ServiceStatusMappingProfile).Assembly);
        provider = services.BuildServiceProvider();
        mapper = provider.GetRequiredService<IMapper>();
    }

    [Fact]
    public void Configuration_IsValid()
    {
        mapper.ConfigurationProvider.AssertConfigurationIsValid();
    }

    [Fact]
    public void MapsTheFiveFields()
    {
        var error = new ServiceError
        {
            Id = 7,
            OccurredAtUtc = Occurred,
            Service = ExternalService.MapData,
            Server = MapDataServerRole.Main,
            Kind = FailureKind.UnexpectedStatus,
            StatusCode = 502
        };

        var response = mapper.Map<ServiceErrorResponse>(error);

        Assert.Equal(new ServiceErrorResponse(Occurred, "mapData", "main", "unexpectedStatus", 502), response);
    }

    [Theory]
    [InlineData(ExternalService.Forecast, "forecast")]
    [InlineData(ExternalService.LocationSearch, "locationSearch")]
    [InlineData(ExternalService.MapData, "mapData")]
    public void MapsEachService(ExternalService service, string expected)
    {
        var response = mapper.Map<ServiceErrorResponse>(new ServiceError { Service = service });

        Assert.Equal(expected, response.Service);
    }

    [Theory]
    [InlineData(FailureKind.Timeout, "timeout")]
    [InlineData(FailureKind.Network, "network")]
    [InlineData(FailureKind.UnexpectedStatus, "unexpectedStatus")]
    [InlineData(FailureKind.InvalidResponse, "invalidResponse")]
    public void MapsEachKind(FailureKind kind, string expected)
    {
        var response = mapper.Map<ServiceErrorResponse>(new ServiceError { Kind = kind });

        Assert.Equal(expected, response.Kind);
    }

    [Theory]
    [InlineData(MapDataServerRole.Main, "main")]
    [InlineData(MapDataServerRole.Fallback, "fallback")]
    [InlineData(null, null)]
    public void MapsTheServer(MapDataServerRole? server, string? expected)
    {
        var response = mapper.Map<ServiceErrorResponse>(new ServiceError { Server = server });

        Assert.Equal(expected, response.Server);
    }

    [Fact]
    public void KeepsTheTotalAndTheOrder()
    {
        var listing = new ServiceErrorListing(
            73,
            [
                new ServiceError { Id = 2, OccurredAtUtc = Occurred, Kind = FailureKind.Network },
                new ServiceError { Id = 1, OccurredAtUtc = Occurred.AddMinutes(-1), Kind = FailureKind.Timeout }
            ]);

        var response = mapper.Map<ServiceErrorListResponse>(listing);

        Assert.Equal(73, response.Total);
        Assert.Equal(["network", "timeout"], response.Errors.Select(error => error.Kind));
    }

    // The status answer of the live check (contracts/service-status-api.md).
    [Fact]
    public void MapsAnAvailableService()
    {
        var check = new ServiceCheck(
            CheckedService.Forecast, true, TimeSpan.FromMilliseconds(412.4), TimeSpan.FromSeconds(4), null, null);

        var response = mapper.Map<ServiceCheckResponse>(check);

        Assert.Equal(new ServiceCheckResponse("forecast", true, 412, 4, null), response);
    }

    [Fact]
    public void MapsAnUnavailableServiceWithItsFailure()
    {
        var check = new ServiceCheck(
            CheckedService.MapDataFallback, false, null, TimeSpan.FromSeconds(6), FailureKind.UnexpectedStatus, 502);

        var response = mapper.Map<ServiceCheckResponse>(check);

        Assert.Equal("mapDataFallback", response.Service);
        Assert.Null(response.ResponseTimeMs);
        Assert.Equal(6, response.TimeoutSeconds);
        Assert.Equal(new ServiceFailureResponse("unexpectedStatus", 502), response.Failure);
    }

    [Theory]
    [InlineData(CheckedService.Forecast, "forecast")]
    [InlineData(CheckedService.LocationSearch, "locationSearch")]
    [InlineData(CheckedService.MapDataMain, "mapDataMain")]
    [InlineData(CheckedService.MapDataFallback, "mapDataFallback")]
    public void MapsEachCheckedService(CheckedService service, string expected)
    {
        Assert.Equal(expected, ServiceStatusMappingProfile.CheckedName(service));
    }

    [Fact]
    public void KeepsTheCheckTimeAndTheOrder()
    {
        var checkedAt = new DateTimeOffset(Occurred);
        var report = new ServiceStatusReport(
            checkedAt,
            [
                new ServiceCheck(CheckedService.Forecast, true, TimeSpan.Zero, TimeSpan.FromSeconds(4), null, null),
                new ServiceCheck(CheckedService.LocationSearch, true, TimeSpan.Zero, TimeSpan.FromSeconds(5), null, null)
            ]);

        var response = mapper.Map<ServiceStatusResponse>(report);

        Assert.Equal(checkedAt, response.CheckedAt);
        Assert.Equal(["forecast", "locationSearch"], response.Services.Select(service => service.Service));
    }

    public void Dispose() => provider.Dispose();
}
