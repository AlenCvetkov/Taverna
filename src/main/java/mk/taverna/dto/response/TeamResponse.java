package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record TeamResponse(
    List<Row> people, List<Row> tables, List<Row> food, List<Row> plans, List<Row> notes) {}
