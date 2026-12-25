package mk.taverna.dto.request;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import mk.taverna.mapper.OrderMapper;

public record OrderRequest(long tableId, String idempotencyKey, List<Item> items) {
  public record Item(long productId, long quantity, String note, List<Addon> addons) {}

  public record Addon(long productId, long quantity) {}

  @com.fasterxml.jackson.annotation.JsonCreator(
      mode = com.fasterxml.jackson.annotation.JsonCreator.Mode.DELEGATING)
  public static OrderRequest from(JsonNode body) {
    return OrderMapper.fromRequest(body);
  }
}
