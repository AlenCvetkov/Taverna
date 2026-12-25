package mk.taverna.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record VoidRequest(JsonNode reason, JsonNode requestKey) {}
