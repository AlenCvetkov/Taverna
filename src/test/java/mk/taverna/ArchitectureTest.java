package mk.taverna;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import mk.taverna.dto.request.ImageRequest;
import mk.taverna.dto.request.OrderRequest;
import mk.taverna.dto.request.PaymentRequest;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RequestBody;

class ArchitectureTest {
  private final ObjectMapper json = new ObjectMapper();

  @Test
  void controllersUseServicesAndRequestDtos() throws Exception {
    try (var files = Files.list(Path.of("src/main/java/mk/taverna/controller"))) {
      for (var path : files.filter(f -> f.toString().endsWith("Controller.java")).toList()) {
        var name = path.getFileName().toString().replace(".java", "");
        var controller = Class.forName("mk.taverna.controller." + name);
        for (var field : controller.getDeclaredFields()) {
          assertFalse(field.getType().getPackageName().equals("mk.taverna.repository"), name);
        }
        for (var method : controller.getDeclaredMethods()) {
          for (var param : method.getParameters()) {
            if (param.isAnnotationPresent(RequestBody.class)) {
              assertEquals(
                  "mk.taverna.dto.request", param.getType().getPackageName(), method.toString());
            }
          }
        }
      }
    }
  }

  @Test
  void orderMappingKeepsQuantitiesAndNotes() throws Exception {
    var request =
        json.readValue(
            """
{"tableId":1,"idempotencyKey":"test-order","items":[
  {"productId":2,"quantity":2,"note":"без кромид","addons":[{"productId":3,"quantity":1}]}]}
""",
            OrderRequest.class);
    var item = request.items().getFirst();
    assertEquals(2, item.quantity());
    assertEquals("без кромид", item.note());
    assertEquals(1, item.addons().getFirst().quantity());
  }

  @Test
  void explicitPhotoRemovalAndPaymentGuards() throws Exception {
    assertThrows(
        com.fasterxml.jackson.core.JsonProcessingException.class,
        () -> json.readValue("{}", ImageRequest.class));
    assertNull(json.readValue("{\"imageData\":null}", ImageRequest.class).imageData());
    assertThrows(
        com.fasterxml.jackson.core.JsonProcessingException.class,
        () -> json.readValue("{\"expectedMinor\":0.5}", PaymentRequest.class));
  }
}
