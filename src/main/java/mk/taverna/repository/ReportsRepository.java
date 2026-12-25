package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class ReportsRepository {
  private final Db db;

  public ReportsRepository(Db db) {
    this.db = db;
  }

  public List<Row> sales(String from, String to, String kind) {
    return db.rows(
        """
        SELECT a.ArticleID AS id,a.Sifra AS code,a.Ime AS name,a.Kategorija AS category,a.Aktiven AS active,
          a.Slika IS NOT NULL AS hasPhoto,a.SlikaVerzija AS photoVersion,SUM(v.Kolicina) AS quantity,SUM(v.Iznos) AS totalMinor,COUNT(DISTINCT v.SmetkaID) AS billCount
          FROM ProdadeniArtikliPregled v JOIN Article a ON a.ArticleID=v.ArticleID
          WHERE (? IS NULL OR julianday(v.NaplatenoNa)>=julianday(?)) AND (? IS NULL OR julianday(v.NaplatenoNa)<julianday(?))
          AND (?='all' OR a.Kategorija=?) GROUP BY a.ArticleID ORDER BY quantity DESC,a.Ime COLLATE NOCASE,a.ArticleID
        """,
        from,
        from,
        to,
        to,
        kind,
        kind);
  }

  public long incompleteBills(String from, String to) {
    return db.scalar(
        """
        SELECT COUNT(*) AS n FROM Smetka s WHERE s.Plateno=1 AND s.Otkazana=0
          AND (? IS NULL OR julianday(s.NaplatenoNa)>=julianday(?)) AND (? IS NULL OR julianday(s.NaplatenoNa)<julianday(?))
          AND (NOT EXISTS(SELECT 1 FROM ProdadeniArtikliPregled f WHERE f.SmetkaID=s.SmetkaID)
           OR s.Vkupno+COALESCE((SELECT applied FROM Popust WHERE bill=s.SmetkaID),0)<>COALESCE((SELECT SUM(f.Iznos) FROM ProdadeniArtikliPregled f WHERE f.SmetkaID=s.SmetkaID),0))
        """,
        from,
        from,
        to,
        to);
  }

  public List<Row> products() {
    return db.rows(
        "SELECT ArticleID AS id,Sifra AS code,Ime AS name,Kategorija AS category,Cena AS"
            + " currentMinor,Aktiven AS active,Slika IS NOT NULL AS hasPhoto,SlikaVerzija AS"
            + " photoVersion FROM Article ORDER BY Sifra");
  }

  public Row historicalPrice(Object id, String to) {
    return db.row(
        """
        SELECT Cena AS price,VaziOd AS recordedAt,Izvor AS source FROM IstorijaCeni
          WHERE ArticleID=? AND julianday(VaziOd)<julianday(?) ORDER BY julianday(VaziOd) DESC,CenaID DESC LIMIT 1
        """,
        id,
        to);
  }

  public Row orderPrice(Object id, String from, String to) {
    return db.row(
        """
        SELECT price,recordedAt,'order' AS source FROM (
          SELECT CenaPriNaracka AS price,DodadenoNa AS recordedAt,NarachkaID AS sourceId FROM Narachka WHERE ArticleID=?
          UNION ALL SELECT d.CenaPriNaracka,n.DodadenoNa,d.DodatokNaNarachkaID FROM DodatokNaNarachka d JOIN Narachka n ON n.NarachkaID=d.NarachkaID WHERE d.ArticleID=?)
          WHERE julianday(recordedAt)>=julianday(?) AND julianday(recordedAt)<julianday(?) ORDER BY julianday(recordedAt) DESC,sourceId DESC LIMIT 1
        """,
        id,
        id,
        from,
        to);
  }
}
