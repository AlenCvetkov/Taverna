CREATE TABLE IstorijaCeni(
 CenaID INTEGER PRIMARY KEY,ArticleID INTEGER NOT NULL REFERENCES Article(ArticleID),
 Cena INTEGER NOT NULL CHECK(typeof(Cena)='integer' AND Cena>=0 AND Cena<=9007199254740991),
 VaziOd TEXT NOT NULL CHECK(julianday(VaziOd) IS NOT NULL),
 Izvor TEXT NOT NULL CHECK(Izvor IN('initial','catalog','manual')),
 VnesolLiceID INTEGER REFERENCES Lice(LiceID),
 ZapisanoNa TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX price_history_article_date ON IstorijaCeni(ArticleID,VaziOd,CenaID);
-- Capture only the known current state. Do not fabricate older effective prices.
INSERT INTO IstorijaCeni(ArticleID,Cena,VaziOd,Izvor)
SELECT ArticleID,Cena,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'initial' FROM Article;
CREATE TRIGGER article_price_created AFTER INSERT ON Article BEGIN
 INSERT INTO IstorijaCeni(ArticleID,Cena,VaziOd,Izvor) VALUES(NEW.ArticleID,NEW.Cena,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'catalog');
END;
CREATE TRIGGER article_price_changed AFTER UPDATE OF Cena ON Article WHEN NEW.Cena<>OLD.Cena BEGIN
 INSERT INTO IstorijaCeni(ArticleID,Cena,VaziOd,Izvor) VALUES(NEW.ArticleID,NEW.Cena,strftime('%Y-%m-%dT%H:%M:%fZ','now'),'catalog');
END;
