package mk.taverna.dto.response;

import mk.taverna.model.Row;

public record StatusResponse(Row brand, boolean setupRequired) {}
