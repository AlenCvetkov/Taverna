package mk.taverna.dto.request;

public record ManagementRequest(
    String person,
    String tableId,
    String room,
    String bill,
    String gross,
    String kind,
    String amount,
    String reason,
    String product,
    String blocked,
    String start,
    String finish,
    String id,
    String day,
    String note) {}
