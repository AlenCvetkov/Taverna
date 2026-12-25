package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record RecentPaymentsResponse(List<Row> recent) {}
