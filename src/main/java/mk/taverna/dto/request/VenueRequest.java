package mk.taverna.dto.request;

@com.fasterxml.jackson.annotation.JsonIgnoreProperties({"shape"})
public record VenueRequest(
    String name,
    String id,
    String image,
    String reset,
    String tableId,
    String room,
    String x,
    String y,
    String size,
    String seats) {}
