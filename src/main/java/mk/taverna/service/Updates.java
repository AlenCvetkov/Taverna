package mk.taverna.service;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import mk.taverna.model.Row;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Service
public class Updates {
  private final Map<SseEmitter, Long> subscribers = new ConcurrentHashMap<>();

  public SseEmitter events(Row user) throws IOException {
    var stream = new SseEmitter(3600000L);
    subscribers.put(stream, user.number("id"));
    stream.onCompletion(() -> subscribers.remove(stream));
    stream.onTimeout(stream::complete);
    stream.onError(e -> subscribers.remove(stream));
    stream.send(SseEmitter.event().name("refresh").data("connected"));
    return stream;
  }

  public void changed() {
    broadcast(null, null);
  }

  public void orderAdded(long tableId, long waiterId) {
    broadcast("order:" + tableId, waiterId);
  }

  private void broadcast(String order, Long author) {
    String refresh = Long.toString(System.currentTimeMillis());
    subscribers.forEach(
        (stream, userId) -> {
          // Only other users need the table signal. No order data or staff details go into SSE.
          String data = order != null && !userId.equals(author) ? order : refresh;
          try {
            stream.send(SseEmitter.event().name("refresh").data(data));
          } catch (IOException | IllegalStateException e) {
            subscribers.remove(stream);
          }
        });
  }
}
