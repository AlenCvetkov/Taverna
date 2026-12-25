package mk.taverna.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record CloseShiftRequest(
    String fromLocal, String toLocal, String previewToken, JsonNode requestKey) {}
