package mk.taverna.dto.request;

public record StockRequest(
    String name,
    String contact,
    String unit,
    String minimum,
    String stock,
    String qty,
    String expiry,
    String supplier,
    String cost,
    String product,
    String batch,
    String reason) {}
