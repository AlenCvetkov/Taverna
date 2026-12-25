package mk.taverna.validation;

import com.fasterxml.jackson.databind.JsonNode;
import mk.taverna.exception.Problem;
import mk.taverna.model.Row;

public final class Api {
  public static final long MAX_MINOR = 9007199254740991L;

  public static void check(boolean valid, int status, String error) {
    if (!valid) throw new Problem(status, error);
  }

  public static String field(JsonNode body, String key) {
    return body.path(key).asText("").strip();
  }

  public static long integer(JsonNode body, String key) {
    return Inputs.number(field(body, key));
  }

  public static String requestKey(JsonNode key) {
    check(
        key != null && key.isTextual() && key.asText().matches("[A-Za-z0-9_-]{8,128}"),
        400,
        "Невалиден клуч за барањето.");
    return key.asText();
  }

  public static String sha256(String value) {
    try {
      byte[] bytes = value.getBytes(java.nio.charset.StandardCharsets.UTF_8);
      return java.util.HexFormat.of()
          .formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes));
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  public static Row ok() {
    return Row.of("ok", true);
  }
}
