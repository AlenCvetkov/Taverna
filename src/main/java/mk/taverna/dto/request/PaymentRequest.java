package mk.taverna.dto.request;

import static mk.taverna.validation.Api.check;

import com.fasterxml.jackson.databind.JsonNode;

public record PaymentRequest(String paymentMethod, Long expectedBillId, Long expectedMinor) {
  public static final PaymentRequest EMPTY = new PaymentRequest("unknown", null, null);

  private static Long optionalAmount(JsonNode input, String key) {
    if (!input.has(key)) return null;
    var value = input.get(key);
    check(
        value.isIntegralNumber() && value.canConvertToLong(),
        400,
        "Невалидни податоци за наплата.");
    return value.longValue();
  }

  @com.fasterxml.jackson.annotation.JsonCreator(
      mode = com.fasterxml.jackson.annotation.JsonCreator.Mode.DELEGATING)
  public static PaymentRequest from(JsonNode input) {
    check(input.isObject(), 400, "Невалидни податоци за наплата.");
    return new PaymentRequest(
        input.path("paymentMethod").asText("unknown"),
        optionalAmount(input, "expectedBillId"),
        optionalAmount(input, "expectedMinor"));
  }
}
