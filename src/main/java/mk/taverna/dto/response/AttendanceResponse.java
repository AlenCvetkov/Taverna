package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record AttendanceResponse(
    Row range,
    Long personId,
    List<Row> people,
    List<Row> records,
    long total,
    int limit,
    int presentCount) {}
