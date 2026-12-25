package mk.taverna.service;

import static mk.taverna.validation.Api.check;
import static mk.taverna.validation.Inputs.text;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import mk.taverna.dto.request.LoginRequest;
import mk.taverna.dto.request.SetupRequest;
import mk.taverna.dto.response.StatusResponse;
import mk.taverna.dto.response.UserResponse;
import mk.taverna.model.Row;
import mk.taverna.repository.AuthRepository;
import mk.taverna.repository.Db;
import mk.taverna.security.Passwords;
import mk.taverna.security.Sessions;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

  private final Db db;
  private final AuthRepository repository;
  private final Sessions sessions;

  public AuthService(Db db, AuthRepository repository, Sessions sessions) {
    this.db = db;
    this.repository = repository;
    this.sessions = sessions;
  }

  public StatusResponse status() {
    return new StatusResponse(repository.brand(), repository.accountCount() == 0);
  }

  public ResponseEntity<Row> setup(SetupRequest input) {
    String username = text(input.username()).toLowerCase(Locale.ROOT);
    String name = text(input.name()).isEmpty() ? text(input.username()) : text(input.name());
    String password = java.util.Objects.requireNonNullElse(input.password(), "");
    check(repository.accountCount() == 0, 409, "Почетното поставување е завршено.");
    check(!username.isEmpty() && !password.isEmpty(), 400, "Пополнете ги сите полиња.");
    var key = Passwords.create(password);
    long id =
        db.tx(
            () -> {
              check(repository.accountCount() == 0, 409, "Почетното поставување е завршено.");
              return repository.createDirector(name, username, key.salt(), key.hash());
            });
    return sessions.login(id, 201);
  }

  public ResponseEntity<Row> login(LoginRequest input) {
    String username = text(input.username());
    if (username.isEmpty()) username = text(input.email());
    Row account = repository.credentials(username.toLowerCase(Locale.ROOT));
    check(
        account != null
            && new Passwords(account.text("Sol"), account.text("LozinkaHash"))
                .matches(java.util.Objects.requireNonNullElse(input.password(), "")),
        401,
        "Корисничкото име или лозинката не се точни.");
    return sessions.login(account.number("LiceID"), 200);
  }

  public ResponseEntity<Row> logout(HttpServletRequest request) {
    return sessions.logout(request);
  }

  public UserResponse me(Row user) {
    return new UserResponse(user);
  }
}
