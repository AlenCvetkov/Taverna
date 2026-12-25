package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record TablesResponse(FloorPlan plan, List<Row> tables, Row brand) {}
