using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Services;

namespace SpekLaiku.UnitTests;

/// <summary>Stands in for the service error recorder and keeps what it was asked to record (feature 015).</summary>
public sealed class RecordingServiceErrorRecorder : IServiceErrorRecorder
{
    public List<(ExternalServiceException Failure, MapDataServerRole? Server)> Recorded { get; } = [];

    public Task RecordAsync(ExternalServiceException failure, MapDataServerRole? server)
    {
        Recorded.Add((failure, server));
        return Task.CompletedTask;
    }
}
