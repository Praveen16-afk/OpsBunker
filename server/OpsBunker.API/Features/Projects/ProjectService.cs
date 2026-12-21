using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Projects;

public sealed class ProjectService(OpsBunkerDbContext db)
{
    private IQueryable<Project> Owned(Guid owner) => db.Projects.Where(p => p.UserId == owner);

    public async Task<ProjectPage> ListAsync(Guid owner, ProjectQuery filter, CancellationToken ct)
    {
        var query = Owned(owner).AsNoTracking();
        if (filter.Archived is bool archived)
            query = query.Where(p => (p.Status == ProjectStatus.Archived) == archived);

        var total = await query.CountAsync(ct);
        var projects = await query.OrderBy(p => p.Id).Skip((filter.Page - 1) * filter.PageSize)
            .Take(filter.PageSize).ToListAsync(ct);
        return new(projects.ConvertAll(ProjectResponse.From), filter.Page, filter.PageSize, total);
    }

    public async Task<ProjectResponse?> GetAsync(Guid owner, Guid id, CancellationToken ct)
    {
        var project = await Owned(owner).AsNoTracking().SingleOrDefaultAsync(p => p.Id == id, ct);
        return project is null ? null : ProjectResponse.From(project);
    }

    public async Task<ProjectResponse> CreateAsync(Guid owner, ProjectRequest request, CancellationToken ct)
    {
        var project = new Project
        {
            Id = Guid.NewGuid(), UserId = owner, Name = request.Name.Trim(), CreatedAt = DateTimeOffset.UtcNow
        };
        Apply(project, request);
        db.Projects.Add(project);
        await db.SaveChangesAsync(ct);
        return ProjectResponse.From(project);
    }

    public async Task<ProjectResponse?> UpdateAsync(Guid owner, Guid id, ProjectRequest request, CancellationToken ct)
    {
        var project = await Owned(owner).SingleOrDefaultAsync(p => p.Id == id, ct);
        if (project is null) return null;
        Apply(project, request);
        await db.SaveChangesAsync(ct);
        return ProjectResponse.From(project);
    }

    public async Task<ProjectResponse?> ArchiveAsync(Guid owner, Guid id, CancellationToken ct)
    {
        var project = await Owned(owner).SingleOrDefaultAsync(p => p.Id == id, ct);
        if (project is null) return null;
        if (project.Status != ProjectStatus.Archived)
        {
            project.Status = ProjectStatus.Archived;
            project.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
        }
        return ProjectResponse.From(project);
    }

    public async Task<bool> DeleteAsync(Guid owner, Guid id, CancellationToken ct)
    {
        var project = await Owned(owner).SingleOrDefaultAsync(p => p.Id == id, ct);
        if (project is null) return false;
        db.Projects.Remove(project);
        await db.SaveChangesAsync(ct);
        return true;
    }

    private static void Apply(Project project, ProjectRequest request)
    {
        project.Name = request.Name.Trim();
        project.Description = Clean(request.Description);
        project.OrganizationAlias = Clean(request.OrganizationAlias);
        project.StartDate = request.StartDate;
        project.EndDate = request.EndDate;
        project.Status = request.Status;
        project.UpdatedAt = DateTimeOffset.UtcNow;
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
