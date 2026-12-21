using System.Text.Json.Nodes;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.Options;
using Microsoft.OpenApi;

namespace OpsBunker.API.Features.Entries;

// Custom enum parsing and configurable lengths are invisible to the default schema generator.
internal sealed class EntrySchemaTransformer(IOptions<EntryLimits> options) : IOpenApiSchemaTransformer
{
    public Task TransformAsync(OpenApiSchema schema, OpenApiSchemaTransformerContext context, CancellationToken ct)
    {
        var type = context.JsonTypeInfo.Type;
        var enumType = Nullable.GetUnderlyingType(type) ?? type;
        if (enumType == typeof(EntryCategory) || enumType == typeof(EntrySensitivity))
        {
            var target = schema.OneOf?.OfType<OpenApiSchema>().FirstOrDefault(s => s.Type != JsonSchemaType.Null) ?? schema;
            target.Type = JsonSchemaType.String;
            target.Enum = Enum.GetNames(enumType).Select(name => (JsonNode)JsonValue.Create(name)!).ToList();
        }
        if (type == typeof(EntryRequest) && schema.Properties is { } fields)
        {
            var limits = options.Value;
            schema.Required?.Remove("tags");
            void Limit(string name, int value)
            {
                if (fields.TryGetValue(name, out var field) && field is OpenApiSchema text)
                    text.MaxLength = value;
            }
            Limit("title", limits.Title);
            Limit("description", limits.Description);
            Limit("outcome", limits.Outcome);
            Limit("impact", limits.Impact);
            Limit("blockers", limits.Blockers);
            Limit("learnings", limits.Learnings);
            Limit("nextSteps", limits.NextSteps);
            if (fields["tags"] is OpenApiSchema tags)
            {
                tags.MaxItems = limits.TagsPerEntry;
                if (tags.Items is OpenApiSchema tag) tag.MaxLength = limits.TagName;
            }
        }
        return Task.CompletedTask;
    }
}
