package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record StockResponse(
    String today,
    List<Row> drinks,
    List<Row> stock,
    List<Row> suppliers,
    List<Row> batches,
    List<Row> recipes,
    List<Row> history) {}
