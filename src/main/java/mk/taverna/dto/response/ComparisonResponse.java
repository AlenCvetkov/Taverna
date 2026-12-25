package mk.taverna.dto.response;

import mk.taverna.model.Row;

public record ComparisonResponse(Row current, Row previous) {}
