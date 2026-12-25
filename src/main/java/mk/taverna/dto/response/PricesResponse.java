package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record PricesResponse(
    String today,
    String referenceDate,
    String timeZone,
    List<Row> products,
    int knownCount,
    int missingCount) {}
