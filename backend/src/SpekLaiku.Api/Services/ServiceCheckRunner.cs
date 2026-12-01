namespace SpekLaiku.Api.Services;

/// <summary>
/// Runs at most one live check at a time (feature 015 spec FR-007, research section 6). A request that arrives while a
/// check runs gets that check's result; the next request after it ends starts a new check, because results are not
/// kept. The check runs in its own scope with its own deadline, so a caller who leaves only stops waiting.
/// </summary>
public sealed class ServiceCheckRunner(IServiceScopeFactory scopes)
{
    /// <summary>
    /// Longer than the longest time limit a service can have (8 seconds), and shorter than the page's 15 seconds
    /// (spec FR-006).
    /// </summary>
    public static readonly TimeSpan CheckDeadline = TimeSpan.FromSeconds(12);

    private readonly Lock gate = new();
    private Task<ServiceStatusReport>? running;

    public Task<ServiceStatusReport> RunAsync(CancellationToken requestToken)
    {
        Task<ServiceStatusReport> check;
        lock (gate)
        {
            running ??= StartAsync();
            check = running;
        }

        return check.WaitAsync(requestToken);
    }

    private async Task<ServiceStatusReport> StartAsync()
    {
        // Yield first, so the lock is released before the check starts working.
        await Task.Yield();
        try
        {
            using var deadline = new CancellationTokenSource(CheckDeadline);
            await using var scope = scopes.CreateAsyncScope();
            var service = scope.ServiceProvider.GetRequiredService<ServiceStatusService>();
            return await service.CheckAsync(deadline.Token);
        }
        finally
        {
            lock (gate)
            {
                running = null;
            }
        }
    }
}
