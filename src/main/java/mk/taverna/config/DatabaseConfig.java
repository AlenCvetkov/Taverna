package mk.taverna.config;

import java.io.IOException;
import java.nio.file.*;
import javax.sql.DataSource;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;
import org.sqlite.*;

@org.springframework.context.annotation.Configuration
public class DatabaseConfig {
  public static Path databasePath(Environment env) {
    return Path.of(env.getProperty("SQLITE_PATH", "data/taverna.sqlite"))
        .toAbsolutePath()
        .normalize();
  }

  @Bean
  public DataSource dataSource(Environment env) throws IOException {
    Path path = databasePath(env);
    Files.createDirectories(path.getParent());
    SQLiteConfig config = new SQLiteConfig();
    config.enforceForeignKeys(true);
    config.setBusyTimeout(5000);
    config.setTransactionMode(SQLiteConfig.TransactionMode.IMMEDIATE);
    SQLiteDataSource source = new SQLiteDataSource(config);
    source.setUrl("jdbc:sqlite:" + path);
    return source;
  }
}
