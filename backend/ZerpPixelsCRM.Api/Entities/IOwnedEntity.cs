namespace ZerpPixelsCRM.Api.Entities;

public interface IOwnedEntity
{
    long? CreatedByUserId { get; set; }
    long? AssignedToUserId { get; set; }
}
