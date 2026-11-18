using ZerpPixelsCRM.Api.DTOs;

namespace ZerpPixelsCRM.Api.Interfaces;

public interface IFinanceDashboardService
{
    Task<FinanceDashboardDto> GetDashboardAsync(CancellationToken cancellationToken = default);
}
