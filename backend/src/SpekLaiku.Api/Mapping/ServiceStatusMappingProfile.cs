using AutoMapper;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.DTOs.Responses;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;

namespace SpekLaiku.Api.Mapping;

/// <summary>
/// Maps the Service status answers (feature 015 contracts/service-status-api.md). The enums become the contract's
/// camelCase names; there are no rules here.
/// </summary>
public sealed class ServiceStatusMappingProfile : Profile
{
    public ServiceStatusMappingProfile()
    {
        CreateMap<ServiceError, ServiceErrorResponse>()
            .ForCtorParam(nameof(ServiceErrorResponse.OccurredAt), options => options.MapFrom(source => source.OccurredAtUtc))
            .ForCtorParam(nameof(ServiceErrorResponse.Service), options => options.MapFrom(source => ServiceName(source.Service)))
            .ForCtorParam(nameof(ServiceErrorResponse.Server), options => options.MapFrom(source => ServerName(source.Server)))
            .ForCtorParam(nameof(ServiceErrorResponse.Kind), options => options.MapFrom(source => KindName(source.Kind)))
            .ForCtorParam(nameof(ServiceErrorResponse.StatusCode), options => options.MapFrom(source => source.StatusCode));

        CreateMap<ServiceErrorListing, ServiceErrorListResponse>()
            .ForCtorParam(nameof(ServiceErrorListResponse.Total), options => options.MapFrom(source => source.Total))
            .ForCtorParam(nameof(ServiceErrorListResponse.Errors), options => options.MapFrom(source => source.Errors));

        CreateMap<ServiceCheck, ServiceCheckResponse>()
            .ForCtorParam(nameof(ServiceCheckResponse.Service), options => options.MapFrom(source => CheckedName(source.Service)))
            .ForCtorParam(nameof(ServiceCheckResponse.Available), options => options.MapFrom(source => source.Available))
            .ForCtorParam(
                nameof(ServiceCheckResponse.ResponseTimeMs),
                options => options.MapFrom(source => WholeMilliseconds(source.ResponseTime)))
            .ForCtorParam(
                nameof(ServiceCheckResponse.TimeoutSeconds),
                options => options.MapFrom(source => (int)source.TimeLimit.TotalSeconds))
            .ForCtorParam(nameof(ServiceCheckResponse.Failure), options => options.MapFrom(source => Failure(source)));

        CreateMap<ServiceStatusReport, ServiceStatusResponse>()
            .ForCtorParam(nameof(ServiceStatusResponse.CheckedAt), options => options.MapFrom(source => source.CheckedAt))
            .ForCtorParam(nameof(ServiceStatusResponse.Services), options => options.MapFrom(source => source.Services));
    }

    public static string CheckedName(CheckedService service) => service switch
    {
        CheckedService.Forecast => "forecast",
        CheckedService.LocationSearch => "locationSearch",
        CheckedService.MapDataMain => "mapDataMain",
        CheckedService.MapDataFallback => "mapDataFallback",
        _ => throw new ArgumentOutOfRangeException(nameof(service), service, null)
    };

    private static int? WholeMilliseconds(TimeSpan? time) =>
        time is { } value ? (int)Math.Round(value.TotalMilliseconds) : null;

    private static ServiceFailureResponse? Failure(ServiceCheck check) =>
        check.Kind is { } kind ? new ServiceFailureResponse(KindName(kind), check.StatusCode) : null;

    public static string ServiceName(ExternalService service) => service switch
    {
        ExternalService.Forecast => "forecast",
        ExternalService.LocationSearch => "locationSearch",
        ExternalService.MapData => "mapData",
        _ => throw new ArgumentOutOfRangeException(nameof(service), service, null)
    };

    public static string? ServerName(MapDataServerRole? server) => server switch
    {
        MapDataServerRole.Main => "main",
        MapDataServerRole.Fallback => "fallback",
        null => null,
        _ => throw new ArgumentOutOfRangeException(nameof(server), server, null)
    };

    public static string KindName(FailureKind kind) => kind switch
    {
        FailureKind.Timeout => "timeout",
        FailureKind.Network => "network",
        FailureKind.UnexpectedStatus => "unexpectedStatus",
        FailureKind.InvalidResponse => "invalidResponse",
        _ => throw new ArgumentOutOfRangeException(nameof(kind), kind, null)
    };
}
