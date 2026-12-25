package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class ShiftReportRepository {
  private final Db db;

  public ShiftReportRepository(Db db) {
    this.db = db;
  }

  public List<Row> payments(String from, String to) {
    return db.rows(
        """
        SELECT p.NaplataID AS id,p.SmetkaID AS billId,p.Iznos AS amountMinor,p.Nacin AS method,
         p.DatumVreme AS at,l.Ime AS receivedBy,m.Tip||m.Broj AS tableLabel FROM Naplata p JOIN Lice l ON l.LiceID=p.PrimilLiceID
         JOIN Smetka s USING(SmetkaID) JOIN Masa m USING(MasaID)
         WHERE julianday(p.DatumVreme)>=julianday(?) AND julianday(p.DatumVreme)<julianday(?) ORDER BY p.NaplataID
        """,
        from,
        to);
  }

  public long discount(Object billId) {
    return db.scalar("SELECT COALESCE(SUM(applied),0) FROM Popust WHERE bill=?", billId);
  }

  public List<Row> items(Object billId) {
    return db.rows(
        "SELECT KelnerID,KelnerIme,BrojNaArtikli,Vkupno,Stornirana,l.Sifra FROM NarachkaPregled n"
            + " JOIN Lice l ON l.LiceID=n.KelnerID WHERE SmetkaID=? ORDER BY NarachkaID",
        billId);
  }

  public List<Row> voids(String from, String to) {
    return db.rows(
        """
        SELECT StornoID AS id,NarachkaID AS itemId,Masa AS tableLabel,ImePriNaracka AS name,BrojNaArtikli AS quantity,
         KelnerID AS waiterId,KelnerIme AS waiter,MenagerIme AS manager,Prichina AS reason,DatumVreme AS at,Iznos AS amountMinor
         FROM StornoPregled WHERE julianday(DatumVreme)>=julianday(?) AND julianday(DatumVreme)<julianday(?) ORDER BY StornoID
        """,
        from,
        to);
  }

  public Row staffCode(long id) {
    return db.row("SELECT Sifra FROM Lice WHERE LiceID=?", id);
  }

  public List<Row> openTables() {
    return db.rows(
        "SELECT m.MasaID AS id,m.Oznaka AS label,i.net AS totalMinor FROM MasaPregled m JOIN Smetka"
            + " s USING(MasaID) JOIN IznosSmetka i ON i.bill=s.SmetkaID WHERE s.Plateno=0 AND"
            + " s.Otkazana=0 ORDER BY Tip,Broj");
  }

  public List<Row> waiters(Object id) {
    return db.rows(
        "SELECT DISTINCT KelnerIme AS name FROM NarachkaPregled n JOIN Smetka s USING(SmetkaID)"
            + " WHERE n.MasaID=? AND s.Plateno=0 AND s.Otkazana=0 AND n.Stornirana=0",
        id);
  }

  public List<Row> overlappingShifts(String to, String from) {
    return db.rows(
        "SELECT SmenaID AS id,Od AS fromUtc,Do AS toUtc FROM Smena WHERE julianday(Od)<julianday(?)"
            + " AND julianday(Do)>julianday(?) ORDER BY SmenaID",
        to,
        from);
  }
}
