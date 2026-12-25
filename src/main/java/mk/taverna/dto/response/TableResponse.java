package mk.taverna.dto.response;

import mk.taverna.model.Row;

public record TableResponse(Details table) {
  public record Details(
      long id, String type, int number, String label, java.util.List<Row> orders) {}
}
