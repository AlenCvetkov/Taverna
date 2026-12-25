package mk.taverna.service;

import static mk.taverna.validation.Api.MAX_MINOR;
import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.requestKey;
import static mk.taverna.validation.Inputs.text;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.*;
import mk.taverna.dto.request.CloseShiftRequest;
import mk.taverna.dto.response.ShiftPreviewResponse;
import mk.taverna.dto.response.ShiftsResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.Db;
import mk.taverna.repository.ShiftsRepository;
import mk.taverna.util.Periods;
import org.springframework.stereotype.Service;

@Service
public class ShiftsService {

  private final Db db;
  private final ShiftsRepository repository;
  private final ShiftReport reports;
  private final ObjectMapper json;

  public ShiftsService(Db db, ShiftsRepository repository, ShiftReport reports, ObjectMapper json) {
    this.db = db;
    this.repository = repository;
    this.reports = reports;
    this.json = json;
  }

  public ShiftsResponse list() {
    return new ShiftsResponse(repository.history());
  }

  public Row saved(long id) {
    check(id > 0 && id <= MAX_MINOR, 400, "Невалидна смена.");
    Row result = repository.findById(id);
    check(result != null, 404, "Смената не е пронајдена.");
    try {
      result.put("report", json.readTree(result.text("report")));
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
    return result;
  }

  public ShiftPreviewResponse preview(String fromLocal, String toLocal) {
    Row range = Periods.shift(fromLocal, toLocal);
    return db.tx(() -> new ShiftPreviewResponse(reports.generate(range).report()));
  }

  public Row close(Row user, CloseShiftRequest input) {
    String key = requestKey(input.requestKey()),
        from = text(input.fromLocal()),
        to = text(input.toLocal());
    check(
        !from.isEmpty() && !to.isEmpty(),
        400,
        "Внеси почеток и крај на смената и освежи го прегледот.");
    Row range = Periods.shift(from, to);
    return db.tx(
        () -> {
          Row old = repository.previousRequest(key);
          if (old != null) {
            check(
                old.number("MenagerID") == user.number("id")
                    && old.get("Od").equals(range.get("fromUtc"))
                    && old.get("Do").equals(range.get("toUtc")),
                409,
                "Барањето веќе е искористено.");
            Row result = saved(old.number("SmenaID"));
            result.put("duplicate", true);
            return result;
          }
          var preview = reports.generate(range);
          check(
              !preview.overlaps(), 409, "Избраниот период се преклопува со веќе затворена смена.");
          check(!preview.empty(), 400, "Во периодот нема наплати или сторнирања за затворање.");
          check(
              preview.report().get("previewToken").equals(text(input.previewToken())),
              409,
              "Податоците се променија. Освежи го прегледот пред затворање.");
          long id =
              repository.insertShift(
                  user.get("id"),
                  range.get("fromUtc"),
                  range.get("toUtc"),
                  key,
                  reports.encode(preview.report()));
          for (Row p : preview.payments()) repository.linkPayment(id, p.get("id"));
          Row result = saved(id);
          result.put("duplicate", false);
          return result;
        });
  }
}
