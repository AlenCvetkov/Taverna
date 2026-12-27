package mk.taverna.service;

import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.text;

import mk.taverna.dto.request.ProductRequest;
import mk.taverna.dto.request.ImageRequest;
import mk.taverna.dto.response.ProductsResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.CatalogRepository;
import mk.taverna.util.Products;
import org.springframework.http.*;
import org.springframework.stereotype.Service;

@Service
public class CatalogService {

  private final CatalogRepository repository;
  private final Updates updates;

  public CatalogService(CatalogRepository repository, Updates updates) {
    this.repository = repository;
    this.updates = updates;
  }

  public ProductsResponse list(String kind, String q, boolean includeUnavailable) {
    String query = Products.key(q);
    var rows = repository.catalogProducts();
    rows.forEach(row -> row.put("available", row.flag("active") && row.flag("inStock")));
    if (!includeUnavailable) rows.removeIf(row -> !Boolean.TRUE.equals(row.get("available")));
    rows.removeIf(
        r ->
            !(kind.equals("all")
                    || (kind.isEmpty()
                        ? !r.get("category").equals("addon")
                        : kind.equals(r.get("category"))))
                || !Products.matches(r, query));
    rows.forEach(row -> {
      row.remove("inStock");
      row.put("hasCustomImage", row.flag("hasPhoto"));
      Products.decorate(row);
    });
    return new ProductsResponse(rows);
  }

  public Row add(ProductRequest input) {
    long code = number(input.code()), price = number(input.priceMinor());
    String name = text(input.name()), category = text(input.category());
    boolean valid =
        switch (category) {
          case "kitchen" -> code >= 800 && code <= 899;
          case "bar" -> code >= 501 && code <= 599;
          case "addon" -> code >= 200 && code <= 299;
          default -> false;
        };
    check(
        valid && !name.isEmpty() && price >= 0 && price <= MAX_MINOR,
        400,
        "Проверете категорија, шифра, име и цена.");
    repository.insertProduct(code, name, category, price);
    updates.changed();
    return ok();
  }

  public Row edit(long id, ProductRequest input) {
    if (input.active() != null && !input.active().isNull())
      repository.setActive(input.active().asBoolean() ? 1 : 0, id);
    else {
      String name = text(input.name());
      long price = number(input.priceMinor());
      check(!name.isEmpty() && price >= 0 && price <= MAX_MINOR, 400, "Проверете име и цена.");
      repository.updateProduct(name, price, id);
    }
    updates.changed();
    return ok();
  }

  public ResponseEntity<byte[]> image(long id) {
    Row data = repository.photo(id);
    check(data != null && data.get("Slika") != null, 404, "Нема фотографија за артиклот.");
    var image = Products.image(data.text("Slika"));
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(image.mime()))
        .body(image.bytes());
  }

  public Row upload(long id, ImageRequest input) {
    String data = input.imageData();
    if (data != null) Products.image(data);
    check(repository.savePhoto(data, id) == 1, 404, "Артиклот не е пронајден.");
    updates.changed();
    return ok();
  }
}
