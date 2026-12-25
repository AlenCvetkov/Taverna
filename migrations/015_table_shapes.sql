-- Shape is determined by the type, including for plans saved before this release.
CREATE VIEW OblikMasa AS
SELECT MasaID, CASE Tip WHEN 'O' THEN 'round' WHEN 'P' THEN 'wide' ELSE 'square' END AS shape FROM Masa;

UPDATE PozicijaMasa SET shape=(SELECT shape FROM OblikMasa WHERE MasaID=tableId)
WHERE shape<>(SELECT shape FROM OblikMasa WHERE MasaID=tableId);

CREATE TRIGGER sync_table_type AFTER UPDATE OF Tip ON Masa
WHEN NEW.Tip<>OLD.Tip BEGIN
 UPDATE PozicijaMasa SET shape=(SELECT shape FROM OblikMasa WHERE MasaID=NEW.MasaID) WHERE tableId=NEW.MasaID;
END;
