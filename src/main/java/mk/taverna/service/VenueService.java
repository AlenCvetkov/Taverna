package mk.taverna.service;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;
import static mk.taverna.validation.Inputs.number;
import static mk.taverna.validation.Inputs.range;
import static mk.taverna.validation.Inputs.required;
import static mk.taverna.validation.Inputs.text;

import mk.taverna.dto.request.VenueRequest;
import mk.taverna.dto.response.VenueResponse;
import mk.taverna.exception.Problem;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.VenueRepository;
import mk.taverna.util.Products;
import org.springframework.http.*;
import org.springframework.stereotype.Service;

@Service
public class VenueService {

  private final Db db;
  private final VenueRepository repository;
  private final FloorService floor;
  private final Updates updates;

  public VenueService(Db db, VenueRepository repository, FloorService floor, Updates updates) {
    this.db = db;
    this.repository = repository;
    this.floor = floor;
    this.updates = updates;
  }

  public VenueResponse venue() {
    return new VenueResponse(repository.rooms(), repository.brand());
  }

  public ResponseEntity<byte[]> logo() {
    Row r = repository.logo();
    check(r != null, 404, "Нема лого.");
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .contentType(MediaType.parseMediaType(r.text("mime")))
        .body((byte[]) r.get("logo"));
  }

  public Row save(String action, VenueRequest b) {
    db.tx(
        () -> {
          switch (action) {
            case "room" -> repository.insertRoom(required(b.name(), 40));
            case "rename" -> repository.renameRoom(required(b.name(), 40), number(b.id()));
            case "image" -> {
              repository.renameVenue(required(b.name(), 50));
              if (!text(b.image()).isEmpty()) {
                var pic = Products.image(text(b.image()));
                repository.setLogo(pic.mime(), pic.bytes());
              } else if (text(b.reset()).equals("on")) repository.clearLogo();
            }
            case "place" -> {
              String shape = floor.shape(number(b.tableId()));
              repository.placeTable(
                  number(b.tableId()),
                  number(b.room()),
                  range(b.x(), 0, 900),
                  range(b.y(), 0, 4900),
                  shape,
                  range(b.size(), 80, 140),
                  range(b.seats(), 1, 16));
            }
            default -> throw new Problem(400, "Непознато дејство.");
          }
          return null;
        });
    updates.changed();
    return ok();
  }
}
