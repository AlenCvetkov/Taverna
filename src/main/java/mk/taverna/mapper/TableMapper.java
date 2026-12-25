package mk.taverna.mapper;

import mk.taverna.dto.response.TableResponse;
import mk.taverna.model.DiningTable;
import mk.taverna.model.Row;

public final class TableMapper {
  private TableMapper() {}

  public static DiningTable fromRow(Row row) {
    return new DiningTable(
        row.number("id"),
        row.text("type"),
        Math.toIntExact(row.number("number")),
        row.text("label"));
  }

  public static TableResponse details(DiningTable table, java.util.List<Row> orders) {
    return new TableResponse(
        new TableResponse.Details(table.id(), table.type(), table.number(), table.label(), orders));
  }
}
