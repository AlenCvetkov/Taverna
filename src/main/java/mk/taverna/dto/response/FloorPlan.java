package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record FloorPlan(long version, List<Row> rooms, List<Row> marks) {}
