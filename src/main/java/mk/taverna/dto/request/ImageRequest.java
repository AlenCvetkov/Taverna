package mk.taverna.dto.request;

import static mk.taverna.validation.Api.check;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.databind.JsonNode;

public record ImageRequest(String imageData) {
  // Explicit null removes the photo. A missing property must never remove it.
  @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
  public static ImageRequest from(JsonNode body) {
    check(body.has("imageData"), 400, "Недостига фотографија.");
    return new ImageRequest(body.get("imageData").asText(null));
  }
}
