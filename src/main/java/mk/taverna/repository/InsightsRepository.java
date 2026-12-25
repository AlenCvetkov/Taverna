package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class InsightsRepository {
  private final Db db;

  public InsightsRepository(Db db) {
    this.db = db;
  }

  public Row totals(String start, String end) {
    return db.row(
        """
        SELECT COUNT(*) bills,COALESCE(SUM(Iznos),0) revenue FROM Naplata
        WHERE julianday(DatumVreme)>=julianday(?) AND julianday(DatumVreme)<julianday(?)
        """,
        start,
        end);
  }

  public List<Row> timestamps(String start, String end) {
    return db.rows(
        """
        SELECT unixepoch(DatumVreme) stamp FROM Smetka WHERE Otkazana=0
        AND julianday(DatumVreme)>=julianday(?) AND julianday(DatumVreme)<julianday(?)
        """,
        start,
        end);
  }

  public long seconds(String source, String to, String from, long person) {
    String time =
        source.equals("plan")
            ? "SELECT start a, finish b FROM PlanSmena WHERE person=?"
            : "SELECT VlezNa a,IzlezNa b FROM Prisustvo WHERE LiceID=? AND IzlezNa IS NOT NULL";
    return db.scalar(
        "SELECT"
            + " COALESCE(SUM(MAX(0,MIN(unixepoch(b),unixepoch(?))-MAX(unixepoch(a),unixepoch(?)))),0)"
            + " FROM ("
            + time
            + ")",
        to,
        from,
        person);
  }

  public List<Row> payroll(String month) {
    return db.rows(
        """
        SELECT LiceID id,Ime name,COALESCE(p.base,Plata) salary,COALESCE(rate,0) rate,COALESCE(bonus,0) bonus
        FROM Lice LEFT JOIN PlataPlan p ON p.person=LiceID AND p.month=? ORDER BY Ime
        """,
        month);
  }

  public int configurePay(String month, long rate, long bonus, long person) {
    return db.run(
        """
        INSERT INTO PlataPlan(month,person,rate,bonus,base)
        SELECT ?,LiceID,?,?,Plata FROM Lice WHERE LiceID=? AND Plata IS NOT NULL
        ON CONFLICT(month,person) DO UPDATE SET rate=excluded.rate,bonus=excluded.bonus
        """,
        month,
        rate,
        bonus,
        person);
  }
}
