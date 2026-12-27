package mk.taverna.repository;

import java.util.List;
import mk.taverna.model.Row;
import org.springframework.stereotype.Repository;

@Repository
public class CatalogRepository {
  private final Db db;

  public CatalogRepository(Db db) {
    this.db = db;
  }

  public List<Row> catalogProducts() {
    return db.rows(
        """
        SELECT ArticleID AS id,Sifra AS code,Ime AS name,Kategorija AS category,Cena AS priceMinor,
        Aktiven AS active, NOT EXISTS(SELECT 1 FROM Nedostapno WHERE product=ArticleID) AS inStock,
        Slika IS NOT NULL AS hasPhoto,SlikaVerzija AS photoVersion FROM Article ORDER BY Sifra
        """);
  }

  public int insertProduct(long code, String name, String category, long price) {
    return db.run(
        "INSERT INTO Article(Sifra,Ime,Kategorija,Cena) VALUES(?,?,?,?)",
        code,
        name,
        category,
        price);
  }

  public int setActive(int active, long id) {
    return db.run("UPDATE Article SET Aktiven=? WHERE ArticleID=?", active, id);
  }

  public int updateProduct(String name, long price, long id) {
    return db.run("UPDATE Article SET Ime=?,Cena=? WHERE ArticleID=?", name, price, id);
  }

  public Row photo(long id) {
    return db.row("SELECT Slika FROM Article WHERE ArticleID=?", id);
  }

  public int savePhoto(String data, long id) {
    return db.run(
        "UPDATE Article SET Slika=?,SlikaVerzija=SlikaVerzija+1 WHERE ArticleID=?", data, id);
  }
}
