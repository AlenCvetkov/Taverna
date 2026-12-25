package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record OrderResponse(
    long orderId,
    @com.fasterxml.jackson.annotation.JsonInclude(
            com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
        Long billId,
    boolean duplicate,
    FloorPlan plan,
    List<Row> tables,
    Row brand) {}
