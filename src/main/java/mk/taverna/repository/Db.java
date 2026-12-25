package mk.taverna.repository;

import java.util.*;
import java.util.function.Supplier;
import javax.sql.DataSource;
import mk.taverna.model.Row;
import org.springframework.jdbc.core.*;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.*;

@Component
public final class Db {
  private final JdbcTemplate jdbc;
  private final TransactionTemplate transaction;

  public Db(DataSource source) {
    jdbc = new JdbcTemplate(source);
    transaction = new TransactionTemplate(new DataSourceTransactionManager(source));
  }

  public <T> T tx(Supplier<T> work) {
    return transaction.execute(status -> work.get());
  }

  public List<Row> rows(String sql, Object... params) {
    return jdbc.query(
        sql,
        (rs, i) -> {
          Row row = new Row();
          var meta = rs.getMetaData();
          for (int j = 1; j <= meta.getColumnCount(); j++)
            row.put(meta.getColumnLabel(j), rs.getObject(j));
          return row;
        },
        params);
  }

  public Row row(String sql, Object... params) {
    var result = rows(sql, params);
    return result.isEmpty() ? null : result.getFirst();
  }

  public long scalar(String sql, Object... params) {
    return Objects.requireNonNull(jdbc.queryForObject(sql, Long.class, params));
  }

  public int run(String sql, Object... params) {
    return jdbc.update(sql, params);
  }

  public long insert(String sql, Object... params) {
    if (!TransactionSynchronizationManager.isActualTransactionActive())
      throw new IllegalStateException("Insert requires a transaction");
    run(sql, params);
    return scalar("SELECT last_insert_rowid()");
  }

  public void script(String sql) {
    // SQLite's exec processes full trigger bodies including embedded semicolons.
    jdbc.execute((StatementCallback<Integer>) statement -> statement.executeUpdate(sql));
  }
}
