package mk.taverna.dto.response;

import java.util.List;
import mk.taverna.model.Row;

public record PaymentResponse(
    long paidMinor, long billId, FloorPlan plan, List<Row> tables, Row brand) {}
