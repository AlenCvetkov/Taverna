package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record VoidHistoryResponse(Row range, List<Row> records, long totalMinor) {}
