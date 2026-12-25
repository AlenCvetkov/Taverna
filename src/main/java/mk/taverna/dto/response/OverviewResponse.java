package mk.taverna.dto.response;

import mk.taverna.model.Row;

public record OverviewResponse(Row salesToday, Row open, long totalStaff) {}
