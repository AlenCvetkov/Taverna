package mk.taverna.controller;

import mk.taverna.dto.request.ProductRequest;
import mk.taverna.dto.request.ImageRequest;
import mk.taverna.dto.response.ProductsResponse;
import mk.taverna.model.Row;
import mk.taverna.security.Roles;
import mk.taverna.service.CatalogService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/products")
public class CatalogController {
  private final CatalogService service;

  public CatalogController(CatalogService service) {
    this.service = service;
  }

  @GetMapping
  public ProductsResponse list(
      @RequestParam(defaultValue = "") String kind, @RequestParam(defaultValue = "") String q,
      @RequestParam(defaultValue = "false") boolean includeUnavailable) {
    return service.list(kind, q, includeUnavailable);
  }

  @PostMapping
  @Roles({"manager", "director"})
  public ResponseEntity<Row> add(@RequestBody ProductRequest input) {
    return Responses.created(service.add(input));
  }

  @PatchMapping("/{id}")
  @Roles({"manager", "director"})
  public Row edit(@PathVariable long id, @RequestBody ProductRequest input) {
    return service.edit(id, input);
  }

  @GetMapping("/{id}/image")
  public ResponseEntity<byte[]> image(@PathVariable long id) {
    return service.image(id);
  }

  @PatchMapping("/{id}/image")
  @Roles({"manager", "director"})
  public Row upload(@PathVariable long id, @RequestBody ImageRequest input) {
    return service.upload(id, input);
  }
}
