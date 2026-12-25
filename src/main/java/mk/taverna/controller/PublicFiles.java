package mk.taverna.controller;

import static mk.taverna.validation.Api.check;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class PublicFiles {
  private static final String LOGIN_PHOTO = "/assets/taverna.png";

  @GetMapping({
    "/",
    "/index.html",
    "/bills/{id:[1-9][0-9]*}",
    "/bills/{id:[1-9][0-9]*}/",
    "/js/**",
    "/styles/**",
    "/assets/products/**",
    LOGIN_PHOTO,
    "/shared/product-utils.mjs"
  })
  ResponseEntity<ClassPathResource> file(HttpServletRequest request) {
    String path = request.getRequestURI();
    if (path.equals("/") || path.startsWith("/bills/")) path = "/index.html";
    check(
        path.equals(LOGIN_PHOTO)
            || path.matches(
                "/(index\\.html|js/[a-zA-Z0-9/-]+\\.js|styles/[a-z-]+\\.css|assets/products/[a-z-]+\\.svg|shared/product-utils\\.mjs)"),
        404,
        "Страницата не е пронајдена.");
    var resource = new ClassPathResource("static" + path);
    check(resource.exists(), 404, "Страницата не е пронајдена.");
    if (path.equals(LOGIN_PHOTO)) {
      return ResponseEntity.ok()
          .contentType(MediaType.IMAGE_PNG)
          .cacheControl(CacheControl.maxAge(Duration.ofHours(12)))
          .body(resource);
    }
    String type =
        path.endsWith(".html")
            ? "text/html"
            : path.endsWith(".css")
                ? "text/css"
                : path.endsWith(".svg") ? "image/svg+xml" : "text/javascript";
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_TYPE, type + "; charset=utf-8")
        .body(resource);
  }
}
