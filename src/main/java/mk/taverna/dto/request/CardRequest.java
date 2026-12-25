package mk.taverna.dto.request;

import com.fasterxml.jackson.databind.JsonNode;

public record CardRequest(String cardCode, String personId, String label, JsonNode requestKey) {
  public String toString() {
    return "CardRequest[redacted]";
  }
}
