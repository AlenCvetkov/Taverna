package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class VoidsRepository {
  private final Db db;

  public VoidsRepository(Db db) {
    this.db = db;
  }

  public Row previousRequest(String key) {
    return db.row("SELECT * FROM Storno WHERE BaranjeID=?", key);
  }

  public Row findItem(long id) {
    return db.row(
        "SELECT n.*,s.Plateno,s.Otkazana FROM NarachkaPregled n JOIN Smetka s USING(SmetkaID) WHERE"
            + " n.NarachkaID=?",
        id);
  }

  public long insertVoid(long itemId, Object managerId, String reason, Object vkupno, String key) {
    return db.insert(
        "INSERT INTO Storno(NarachkaID,MenagerID,Prichina,Iznos,BaranjeID) VALUES(?,?,?,?,?)",
        itemId,
        managerId,
        reason,
        vkupno,
        key);
  }

  public List<Row> history(String from, String to) {
    return db.rows(
        """
        SELECT StornoID AS id,NarachkaID AS itemId,SmetkaID AS billId,Masa AS tableLabel,
          SifraPriNaracka AS code,ImePriNaracka AS name,BrojNaArtikli AS quantity,KelnerIme AS waiter,MenagerIme AS manager,
          Prichina AS reason,DatumVreme AS at,Iznos AS amountMinor FROM StornoPregled
          WHERE (? IS NULL OR julianday(DatumVreme)>=julianday(?)) AND (? IS NULL OR julianday(DatumVreme)<julianday(?)) ORDER BY StornoID DESC
        """,
        from,
        from,
        to,
        to);
  }
}
