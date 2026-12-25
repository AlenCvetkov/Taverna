package mk.taverna.security;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Api.ok;

import jakarta.servlet.http.*;
import java.net.URI;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import mk.taverna.controller.PublicFiles;
import mk.taverna.model.Row;
import mk.taverna.repository.SessionsRepository;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public final class Sessions implements HandlerInterceptor {
  private static final String COOKIE = "taverna_session";
  private static final long TTL = 8 * 3600;
  private static final Set<String> PUBLIC =
      Set.of("/api/login", "/api/logout", "/api/status", "/api/setup", "/api/venue/logo");

  private record Session(long id, long expires) {}

  private final Map<String, Session> sessions = new ConcurrentHashMap<>();

  private final SessionsRepository repository;

  public Sessions(SessionsRepository repository) {
    this.repository = repository;
  }

  private String token(HttpServletRequest request) {
    if (request.getCookies() != null)
      for (Cookie c : request.getCookies()) if (COOKIE.equals(c.getName())) return c.getValue();
    return "";
  }

  private Row account(long id) {
    return repository.account(id);
  }

  public ResponseEntity<Row> login(long id, int status) {
    long now = System.currentTimeMillis();
    sessions.values().removeIf(s -> s.expires <= now);
    String key = Passwords.random(32);
    Row account = account(id);
    check(account != null, 401, "Најавете се за да продолжите.");
    sessions.put(key, new Session(id, now + TTL * 1000));
    return ResponseEntity.status(status)
        .header(HttpHeaders.SET_COOKIE, cookie(key, TTL))
        .body(Row.of("user", account));
  }

  public ResponseEntity<Row> logout(HttpServletRequest request) {
    sessions.remove(token(request));
    return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie("", 0)).body(ok());
  }

  private String cookie(String token, long age) {
    return ResponseCookie.from(COOKIE, token)
        .path("/")
        .httpOnly(true)
        .sameSite("Strict")
        .maxAge(age)
        .build()
        .toString();
  }

  @Override
  public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'"
            + " https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com;"
            + " connect-src 'self'; form-action 'self'; frame-ancestors 'none'");
    if (!(handler instanceof HandlerMethod method)
        || org.springframework.boot.web.servlet.error.ErrorController.class.isAssignableFrom(
            method.getBeanType())
        || method.getBeanType() == PublicFiles.class) return true;

    String path = req.getRequestURI();
    if (Set.of("POST", "PATCH", "DELETE").contains(req.getMethod())) {
      String origin = req.getHeader("Origin");
      if (origin != null) {
        URI uri = URI.create(origin);
        check(
            Objects.equals(uri.getRawAuthority(), req.getHeader("Host"))
                && req.getScheme().equals(uri.getScheme()),
            403,
            "Барањето е одбиено.");
      }
      check(
          req.getContentLengthLong() <= (path.endsWith("/image") ? 1500000 : 100000),
          413,
          "Барањето е преголемо.");
    }
    if (PUBLIC.contains(path)) return true;
    Session session = sessions.get(token(req));
    Row user =
        session != null && session.expires > System.currentTimeMillis()
            ? account(session.id)
            : null;
    check(user != null, 401, "Најавете се за да продолжите.");
    Roles access = method.getMethodAnnotation(Roles.class);
    if (access == null) access = method.getBeanType().getAnnotation(Roles.class);
    check(
        access == null || Arrays.asList(access.value()).contains(user.text("role")),
        403,
        "Немате дозвола за оваа функција.");
    req.setAttribute("user", user);
    return true;
  }
}
