package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record SalesResponse(
    Row range, String kind, String q, List<Row> products, Row summary, long incompleteBillCount) {}
