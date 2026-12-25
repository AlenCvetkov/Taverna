package mk.taverna.mapper;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.integer;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import mk.taverna.dto.request.OrderRequest;

public final class OrderMapper {
  private OrderMapper() {}

  public static OrderRequest fromRequest(JsonNode body) {
    long tableId = integer(body, "tableId");
    String key = body.path("idempotencyKey").asText("");
    JsonNode items = body.path("items");
    check(
        !key.isBlank()
            && key.length() <= 200
            && items.isArray()
            && !items.isEmpty()
            && items.size() <= 100,
        400,
        "Додајте барем еден артикл.");
    var lines = new ArrayList<OrderRequest.Item>();
    for (JsonNode item : items) {
      var extras = item.path("addons");
      check(
          extras.isMissingNode() || extras.isArray() && extras.size() <= 50,
          400,
          "Проверете ги додатоците.");
      var additions = new ArrayList<OrderRequest.Addon>();
      for (JsonNode extra : extras)
        additions.add(
            new OrderRequest.Addon(integer(extra, "productId"), integer(extra, "quantity")));
      lines.add(
          new OrderRequest.Item(
              integer(item, "productId"),
              integer(item, "quantity"),
              item.path("note").asText(""),
              java.util.List.copyOf(additions)));
    }
    return new OrderRequest(tableId, key, java.util.List.copyOf(lines));
  }
}
