package mk.taverna.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record ProductRequest(
    String code,
    String priceMinor,
    String name,
    String category,
    JsonNode active) {}
