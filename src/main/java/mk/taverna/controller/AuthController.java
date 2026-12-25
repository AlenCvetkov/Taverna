package mk.taverna.controller;

import jakarta.servlet.http.HttpServletRequest;
import mk.taverna.dto.request.LoginRequest;
import mk.taverna.dto.request.SetupRequest;
import mk.taverna.dto.response.StatusResponse;
import mk.taverna.dto.response.UserResponse;
import mk.taverna.model.Row;
import mk.taverna.service.AuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {
  private final AuthService service;

  public AuthController(AuthService service) {
    this.service = service;
  }

  @GetMapping("/status")
  public StatusResponse status() {
    return service.status();
  }

  @PostMapping("/setup")
  public ResponseEntity<Row> setup(@RequestBody SetupRequest input) {
    return service.setup(input);
  }

  @PostMapping("/login")
  public ResponseEntity<Row> login(@RequestBody LoginRequest input) {
    return service.login(input);
  }

  @PostMapping("/logout")
  public ResponseEntity<Row> logout(HttpServletRequest request) {
    return service.logout(request);
  }

  @GetMapping("/me")
  public UserResponse me(@RequestAttribute Row user) {
    return service.me(user);
  }
}
