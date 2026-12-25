package mk.taverna;

import java.io.IOException;
import java.net.*;
import java.nio.file.*;
import java.util.Collections;
import mk.taverna.config.DatabaseConfig;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;

@SpringBootApplication
public class TavernaApplication {
  public static void main(String[] args) throws IOException {
    boolean demo = java.util.Arrays.asList(args).contains("--demo");
    if (Boolean.getBoolean("taverna.watchParent"))
      ProcessHandle.current().parent().ifPresent(p -> p.onExit().thenRun(() -> System.exit(0)));
    if (demo) {
      var dir = Files.createTempDirectory("taverna-demo-");
      Path db = dir.resolve("demo.sqlite");
      dir.toFile().deleteOnExit();
      for (String suffix : new String[] {"", "-wal", "-shm"})
        new java.io.File(db + suffix).deleteOnExit();
      args =
          new String[] {
            "--server.port=0",
            "--server.address=127.0.0.1",
            "--SQLITE_PATH=" + db,
            "--taverna.demo=true"
          };
    }
    var context = SpringApplication.run(TavernaApplication.class, args);
    var env = context.getEnvironment();
    int port = ((ServletWebServerApplicationContext) context).getWebServer().getPort();
    String local = "http://127.0.0.1:" + port;
    System.out.println("Taverna POS: http://localhost:" + port);
    System.out.println("SQLite: " + DatabaseConfig.databasePath(env));
    if ("0.0.0.0".equals(env.getProperty("server.address"))) {
      for (var nic : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        for (var addr : Collections.list(nic.getInetAddresses())) {
          if (addr instanceof Inet4Address && addr.isSiteLocalAddress())
            System.out.println("Telefon: http://" + addr.getHostAddress() + ":" + port);
        }
      }
    }
    if (demo && !Boolean.getBoolean("taverna.noBrowser")) {
      System.out.println("Open " + local + "   |   Stop with Ctrl+C");
      try {
        new ProcessBuilder("rundll32.exe", "url.dll,FileProtocolHandler", local).start();
      } catch (IOException ignored) {
        System.out.println("Open the link in your browser.");
      }
    }
  }
}
