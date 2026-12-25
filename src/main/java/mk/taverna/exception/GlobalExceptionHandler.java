package mk.taverna.exception;

import jakarta.servlet.http.HttpServletRequest;
import mk.taverna.model.Row;
import org.springframework.dao.DataAccessException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {
  private ResponseEntity<Row> error(int status, String message) {
    return ResponseEntity.status(status).body(Row.of("error", message));
  }

  @ExceptionHandler(Problem.class)
  public ResponseEntity<Row> problem(Problem e) {
    return error(e.status, e.getMessage());
  }

  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class,
    IllegalArgumentException.class,
    ArithmeticException.class,
    java.time.DateTimeException.class
  })
  public ResponseEntity<Row> invalid() {
    return error(400, "Невалидни податоци.");
  }

  @ExceptionHandler({NoHandlerFoundException.class, HttpRequestMethodNotSupportedException.class})
  public ResponseEntity<Row> missing(Exception e, HttpServletRequest req) {
    if (e instanceof HttpRequestMethodNotSupportedException
        && !req.getRequestURI().startsWith("/api/")) return error(405, "Методот не е дозволен.");
    return error(404, "Страницата не е пронајдена.");
  }

  @ExceptionHandler(DataAccessException.class)
  public ResponseEntity<Row> database(DataAccessException e) {
    if (e.getMostSpecificCause() instanceof java.sql.SQLException sql && sql.getErrorCode() == 19)
      return error(409, "Податоците веќе постојат или не се дозволени.");
    org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class)
        .error("Database operation failed", e);
    return error(500, "Настана внатрешна грешка.");
  }
}
